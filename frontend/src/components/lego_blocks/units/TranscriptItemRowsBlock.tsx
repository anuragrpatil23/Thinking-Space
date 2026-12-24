import { useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import type { TranscriptItemBlock } from '@/services/lego_blocks/units/parseTranscriptEventsBlock'
import { fmtTime } from '@/services/lego_blocks/units/transcriptRowsBlock'
import { Dot, UsageLabel } from '@/components/lego_blocks/units/TranscriptMarksBlock'
import { TRANSCRIPT_HIT_RING_BLOCK as hitRing } from '@/components/lego_blocks/units/transcriptLookBlock'
import { cn } from '@/lib/utils'

function PasteChip({ n, lines, body, forceOpen }: { n: number; lines: number; body: string; forceOpen: boolean }) {
  const [open, setOpen] = useState(false)
  const shown = open || forceOpen
  return (
    <span className="block">
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        className="text-muted-foreground/80 underline-offset-2 hover:text-foreground hover:underline"
        title={shown ? 'Hide pasted text' : 'Show pasted text'}
      >
        [Pasted text #{n} +{lines} line{lines === 1 ? '' : 's'}]
      </button>
      {shown && (
        <pre className="mt-1 max-h-72 overflow-auto whitespace-pre-wrap rounded border border-border/40 bg-background/70 px-2 py-1.5 text-caption text-foreground/75">
          {body}
        </pre>
      )}
    </span>
  )
}

interface ItemRowProps<Kind extends TranscriptItemBlock['kind']> {
  item: Extract<TranscriptItemBlock, { kind: Kind }>
  id: string
  hit: boolean
}

/** What was asked. */
function PromptRow({ item, id, hit, query, nested }: ItemRowProps<'user'> & { query: string; nested: boolean }) {
  return (
    <div
      id={id}
      data-tx-prompt={nested ? undefined : ''}
      data-tx-hit={hit ? '' : undefined}
      className={cn(
        '-mx-2 flex min-w-0 scroll-mt-4 gap-2 rounded bg-muted/50 px-2 py-1.5 text-foreground/90',
        hit && hitRing,
      )}
    >
      <span className="w-2 shrink-0 select-none text-muted-foreground/70">&gt;</span>
      <div className="min-w-0 flex-1 space-y-1" style={{ overflowWrap: 'anywhere' }}>
        {item.segments.map((seg, i) =>
          seg.kind === 'text'
            ? <div key={i} className="whitespace-pre-wrap">{seg.text}</div>
            : (
              <PasteChip
                key={i}
                {...seg.paste}
                forceOpen={!!query && seg.paste.body.toLowerCase().includes(query)}
              />
            ),
        )}
      </div>
      <span className="flex shrink-0 items-baseline gap-2 text-caption">
        {!nested && <UsageLabel usage={item.usage} />}
        {item.ts !== null && (
          <span className="tabular-nums text-muted-foreground/60" title={new Date(item.ts).toLocaleString()}>
            {fmtTime(item.ts)}
          </span>
        )}
      </span>
    </div>
  )
}

function ReplyRow({ item, id, hit }: ItemRowProps<'assistant'>) {
  return (
    <div
      id={id}
      data-tx-hit={hit ? '' : undefined}
      className={cn('group/reply relative -mx-1 flex min-w-0 rounded px-1', hit && hitRing)}
    >
      {item.ts !== null && (
        // Replies stream for minutes; the time is there when you look for it.
        <span
          className="pointer-events-none absolute right-1 top-0 text-caption tabular-nums text-muted-foreground/50 opacity-0 transition-opacity group-hover/reply:opacity-100"
        >
          {fmtTime(item.ts)}
        </span>
      )}
      <Dot />
      <article
        className={cn(
          'prose prose-sm dark:prose-invert min-w-0 max-w-none flex-1 font-mono text-body leading-[1.7]',
          'text-foreground/85 prose-p:my-2 prose-ul:my-2 prose-ol:my-2 prose-li:my-0.5 prose-pre:my-2',
          // Bold in monospace reads heavy — medium weight, a shade brighter instead.
          'prose-strong:font-medium prose-strong:text-foreground',
          'prose-headings:mb-1 prose-headings:mt-4 prose-headings:text-body prose-headings:font-medium',
          'prose-code:font-normal prose-code:before:content-none prose-code:after:content-none',
        )}
        style={{ overflowWrap: 'anywhere' }}
      >
        <ReactMarkdown remarkPlugins={[remarkGfm]}>{item.text}</ReactMarkdown>
      </article>
    </div>
  )
}

/** One thing said or done that is neither a tool nor another session's message. */
export function TranscriptItemRowBlock({ item, id, hit, query, nested }: {
  item: Exclude<TranscriptItemBlock, { kind: 'tool' | 'peer' }>
  id: string
  hit: boolean
  query: string
  /** A subagent's: no prompt mark, no cost. */
  nested: boolean
}) {
  if (item.kind === 'user') return <PromptRow item={item} id={id} hit={hit} query={query} nested={nested} />
  if (item.kind === 'assistant') return <ReplyRow item={item} id={id} hit={hit} />
  if (item.kind === 'command') {
    return (
      <div id={id} className="flex text-muted-foreground/80">
        <span className="w-4 shrink-0 select-none">&gt;</span>
        <span>{item.name}{item.args ? ` ${item.args}` : ''}</span>
      </div>
    )
  }
  return (
    <div id={id} className="text-muted-foreground/70">
      <span className="select-none text-warning/80">✻ </span>
      Conversation compacted
    </div>
  )
}
