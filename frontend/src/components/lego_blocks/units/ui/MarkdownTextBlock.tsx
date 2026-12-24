import { Children, isValidElement, type ReactNode } from 'react'
import ReactMarkdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { markdownTableComponentsBlock } from '@/components/lego_blocks/units/ui/markdownTableBlock'
import { endMarkdownTablesBlock } from '@/services/lego_blocks/units/markdownTableEndBlock'

// A note's text, read not edited: paragraphs, lists, quotes, tables and code
// as written, at the size of whatever it is set in (a board note, a panel, a
// page). First used for si-research's records. Web links are live; a link to a vault page
// (a .md file, as a paper note from the lit review) is live only where the page
// gives `openLink`, else plain text. Images show their caption, so nothing on
// this page reaches outside the vault.

/** The paragraph begins with bold words, as one that has a heading of its own does. CSS cannot see that: it does not count the words before an element. */
const startsBold = (children: ReactNode): boolean => { const [first] = Children.toArray(children); return isValidElement(first) && first.type === 'strong' }

const COMPONENTS: Components = {
  // `data-starts-bold`: for a page that gives such a paragraph more room.
  p: ({ children }) => <p data-starts-bold={startsBold(children) || undefined} className="mb-2 last:mb-0">{children}</p>,
  ul: ({ children }) => <ul className="mb-2 list-disc space-y-1 pl-4 last:mb-0">{children}</ul>,
  // Text can pick a list up again at 2, after a paragraph between.
  ol: ({ children, start }) => <ol start={start} className="mb-2 list-decimal space-y-1 pl-5 last:mb-0">{children}</ol>,
  h1: ({ children }) => <p className="mb-1 mt-3 font-semibold first:mt-0">{children}</p>,
  h2: ({ children }) => <p className="mb-1 mt-3 font-semibold first:mt-0">{children}</p>,
  h3: ({ children }) => <p className="mb-1 mt-3 font-semibold first:mt-0">{children}</p>,
  h4: ({ children }) => <p className="mb-1 mt-2 font-medium first:mt-0">{children}</p>,
  blockquote: ({ children }) => <blockquote className="mb-2 border-l-2 border-foreground/25 pl-2.5 text-foreground/75 last:mb-0">{children}</blockquote>,
  ...markdownTableComponentsBlock({ size: 'caption', className: 'mb-2 last:mb-0' }),
  pre: ({ children }) => <pre className="mb-2 overflow-x-auto bg-white/60 p-2 text-caption leading-snug last:mb-0 dark:bg-black/30 [&_code]:bg-transparent [&_code]:p-0">{children}</pre>,
  code: ({ children }) => <code className="bg-white/50 px-1 font-mono text-caption dark:bg-black/30">{children}</code>,
  img: ({ alt }) => <span className="italic text-muted-foreground">{alt || 'image'}</span>,
  a: ({ href, children }) => (href && /^https?:\/\//i.test(href)
    ? <a href={href} target="_blank" rel="noreferrer" className="text-link underline-offset-2 hover:underline">{children}</a>
    : <span>{children}</span>),
}

/** What one link may do, when the caller decides every link (see `linkFor`). */
export interface MarkdownLinkActionBlock { onClick: () => void; onHover?: () => void }

export default function MarkdownTextBlock({ text, openLink = null, linkFor }: {
  text: string
  /** Opens a vault page a link points to, by the link as written; null to leave such links plain. */
  openLink?: ((href: string) => void) | null
  /**
   * For text from somewhere untrusted (a drawing's details): every link goes
   * through this, web links included, and one it returns null for is plain words.
   */
  linkFor?: (href: string | undefined) => MarkdownLinkActionBlock | null
}) {
  const components: Components = linkFor
    ? {
        ...COMPONENTS,
        a: ({ href, children }) => {
          const act = linkFor(href)
          return act
            ? <button type="button" onClick={act.onClick} onMouseEnter={act.onHover} onFocus={act.onHover} className="text-left text-link underline-offset-2 hover:underline">{children}</button>
            : <span>{children}</span>
        },
      }
    : openLink
    ? {
        ...COMPONENTS,
        a: ({ href, children }) => (href && /^https?:\/\//i.test(href)
          ? <a href={href} target="_blank" rel="noreferrer" className="text-link underline-offset-2 hover:underline">{children}</a>
          : href && /\.md(?:#.*)?$/i.test(href) && !/^[a-z]+:/i.test(href)
            ? <button type="button" onClick={() => openLink(decodeURI(href.replace(/#.*$/, '')))} className="text-left text-link underline-offset-2 hover:underline">{children}</button>
            : <span>{children}</span>),
      }
    : COMPONENTS
  // untrusted text: raw HTML in it is left out entirely, never drawn
  return <ReactMarkdown remarkPlugins={[remarkGfm]} components={components} skipHtml={!!linkFor}>{endMarkdownTablesBlock(text)}</ReactMarkdown>
}
