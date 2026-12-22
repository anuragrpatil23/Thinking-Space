import { Fragment, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

// Deliberately-minimal inline Markdown renderer. NOT a markdown engine — it
// understands `**bold**`, `*italic*`, `~~struck~~`, inline `` `code` ``, list
// bullets and ATX headings (`## Heading`): the tokens the AI summaries emit and
// the ones a canvas card is written in. Everything else (newlines,
// indentation, list numbers) is passed through verbatim and preserved by
// `whitespace-pre-wrap`, so the block stays as lightweight and responsive as
// the raw <pre> it replaced. If a token is malformed/unbalanced it simply
// renders as literal text — there's no failure mode that hides content.
//
// Headings render as an emphasised span rather than a block element: the
// container is `whitespace-pre-wrap`, so the newline after the heading already
// puts it on its own line, and a real block would fight the preserved
// whitespace for spacing.

// One pass matches either a **bold** run or a `code` run. Non-greedy bodies
// stop at the first closing delimiter; `[\s\S]` lets a run wrap lines, which
// is harmless and keeps the regex simple.
// Italic needs a non-space just inside each mark and no letter just outside,
// so `2 * 3 * 4` and snake_case stay as typed.
const TOKEN_RE = /\*\*([\s\S]+?)\*\*|`([^`]+?)`|~~([^~\n]+?)~~|(?<![\w*])\*(?![\s*])([^*\n]+?)(?<!\s)\*(?![\w*])|(?<![\w_])_(?![\s_])([^_\n]+?)(?<!\s)_(?![\w_])/g

/** `emphasis`: bold and code in the foreground colour (a summary in muted
 *  text). `inherit`: in the text's own colour (a card coloured by its owner). */
type Tone = 'emphasis' | 'inherit'

function renderInline(text: string, tone: Tone): ReactNode[] {
  const nodes: ReactNode[] = []
  let lastIndex = 0
  let match: RegExpExecArray | null
  TOKEN_RE.lastIndex = 0
  let i = 0
  while ((match = TOKEN_RE.exec(text)) !== null) {
    if (match.index > lastIndex) nodes.push(text.slice(lastIndex, match.index))
    if (match[1] !== undefined) {
      nodes.push(
        <strong key={i++} className={cn('font-semibold', tone === 'emphasis' && 'text-foreground/90')}>
          {match[1]}
        </strong>,
      )
    } else if (match[2] !== undefined) {
      nodes.push(
        <code
          key={i++}
          className={cn('rounded bg-muted/50 px-1 py-px font-mono text-[0.92em]', tone === 'emphasis' && 'text-foreground/85')}
        >
          {match[2]}
        </code>,
      )
    } else if (match[3] !== undefined) {
      nodes.push(<s key={i++} className="opacity-50">{match[3]}</s>)
    } else {
      nodes.push(<em key={i++}>{match[4] ?? match[5]}</em>)
    }
    lastIndex = TOKEN_RE.lastIndex
  }
  if (lastIndex < text.length) nodes.push(text.slice(lastIndex))
  return nodes
}

/** `## Heading` at the start of a line, up to six levels. The marker is dropped;
 *  what survives is the emphasis it was standing in for. */
const HEADING_RE = /^(#{1,6})\s+(.*)$/
/** `- item`, `* item` or `+ item`: the marker is drawn as a bullet. */
const BULLET_RE = /^(\s*)[-*+]\s+(.*)$/

function renderLines(text: string, tone: Tone): ReactNode[] {
  const out: ReactNode[] = []
  const lines = text.split('\n')
  lines.forEach((line, i) => {
    if (i > 0) out.push('\n')
    const heading = HEADING_RE.exec(line)
    const bullet = heading ? null : BULLET_RE.exec(line)
    if (bullet) {
      out.push(`${bullet[1]}• `, ...renderInline(bullet[2], tone))
      return
    }
    if (!heading) {
      out.push(...renderInline(line, tone))
      return
    }
    out.push(
      <span
        key={`h-${i}`}
        className={cn(
          // inline-block so the vertical padding lands — margins do nothing on a
          // plain inline span. The air above a heading is what makes it read as
          // the start of a section rather than another line of the last one.
          'inline-block pb-0.5 font-semibold',
          tone === 'emphasis' && 'text-foreground/90',
          i > 0 && 'pt-3',
          // Only the top two levels get a size bump; deeper ones in a summary
          // this compact would be size for its own sake.
          heading[1].length <= 2 && 'text-[1.08em]',
        )}
      >
        {renderInline(heading[2], tone)}
      </span>,
    )
  })
  return out
}

interface Props {
  text: string
  className?: string
  /** Default `emphasis`; `inherit` keeps bold and headings in the text's colour. */
  tone?: Tone
}

/** Render `text` with very light Markdown (`**bold**`, `*italic*`, `~~struck~~`, `` `code` ``, `- item`, `## head`),
 *  preserving all whitespace/newlines. Drop-in replacement for a
 *  `whitespace-pre-wrap` <pre> that was showing raw markdown. */
export default function LightMarkdownTextBlock({ text, className, tone = 'emphasis' }: Props) {
  return (
    <div className={cn('whitespace-pre-wrap break-words', className)}>
      {renderLines(text, tone).map((node, i) => (
        <Fragment key={i}>{node}</Fragment>
      ))}
    </div>
  )
}
