import ReactMarkdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { endMarkdownTablesBlock } from '@/services/lego_blocks/units/markdownTableEndBlock'

// A note's text, read not edited: paragraphs, lists, quotes, tables and code
// as written, at the size of whatever it is set in (a board note, a panel, a
// page). First used for si-research's records. Web links are live; a link to a vault page
// (a .md file, as a paper note from the lit review) is live only where the page
// gives `openLink`, else plain text. Images show their caption, so nothing on
// this page reaches outside the vault.

const COMPONENTS: Components = {
  p: ({ children }) => <p className="mb-2 last:mb-0">{children}</p>,
  ul: ({ children }) => <ul className="mb-2 list-disc space-y-1 pl-4 last:mb-0">{children}</ul>,
  ol: ({ children }) => <ol className="mb-2 list-decimal space-y-1 pl-5 last:mb-0">{children}</ol>,
  h1: ({ children }) => <p className="mb-1 mt-3 font-semibold first:mt-0">{children}</p>,
  h2: ({ children }) => <p className="mb-1 mt-3 font-semibold first:mt-0">{children}</p>,
  h3: ({ children }) => <p className="mb-1 mt-3 font-semibold first:mt-0">{children}</p>,
  h4: ({ children }) => <p className="mb-1 mt-2 font-medium first:mt-0">{children}</p>,
  blockquote: ({ children }) => <blockquote className="mb-2 border-l-2 border-foreground/25 pl-2.5 text-foreground/75 last:mb-0">{children}</blockquote>,
  table: ({ children }) => <div className="mb-2 overflow-x-auto last:mb-0"><table className="w-full border-collapse text-caption">{children}</table></div>,
  th: ({ children }) => <th className="border-b border-foreground/25 px-1.5 py-1 text-left font-semibold">{children}</th>,
  td: ({ children }) => <td className="border-b border-foreground/10 px-1.5 py-1 align-top">{children}</td>,
  pre: ({ children }) => <pre className="mb-2 overflow-x-auto bg-white/60 p-2 text-caption leading-snug last:mb-0 dark:bg-black/30 [&_code]:bg-transparent [&_code]:p-0">{children}</pre>,
  code: ({ children }) => <code className="bg-white/50 px-1 font-mono text-caption dark:bg-black/30">{children}</code>,
  img: ({ alt }) => <span className="italic text-foreground/60">{alt || 'image'}</span>,
  a: ({ href, children }) => (href && /^https?:\/\//i.test(href)
    ? <a href={href} target="_blank" rel="noreferrer" className="text-sky-700 underline-offset-2 hover:underline dark:text-sky-400">{children}</a>
    : <span>{children}</span>),
}

export default function MarkdownTextBlock({ text, openLink = null }: {
  text: string
  /** Opens a vault page a link points to, by the link as written; null to leave such links plain. */
  openLink?: ((href: string) => void) | null
}) {
  const components: Components = openLink
    ? {
        ...COMPONENTS,
        a: ({ href, children }) => (href && /^https?:\/\//i.test(href)
          ? <a href={href} target="_blank" rel="noreferrer" className="text-sky-700 underline-offset-2 hover:underline dark:text-sky-400">{children}</a>
          : href && /\.md(?:#.*)?$/i.test(href) && !/^[a-z]+:/i.test(href)
            ? <button type="button" onClick={() => openLink(decodeURI(href.replace(/#.*$/, '')))} className="text-left text-sky-700 underline-offset-2 hover:underline dark:text-sky-400">{children}</button>
            : <span>{children}</span>),
      }
    : COMPONENTS
  return <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>{endMarkdownTablesBlock(text)}</ReactMarkdown>
}
