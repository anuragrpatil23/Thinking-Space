// What stands between the round brackets of a markdown link, `[words](here)`, read and written in one place:
// for listing a note's links and for mending them after a move.
//
// A name with a space cannot stand there as it is: it is written `My%20note.md` (Obsidian, Notion) or
// `<My note.md>`. Read letter by letter, neither was taken for the file it names.

/** `[1]` a `!` or nothing, `[2]` the words, `[3]` the destination: in `<…>`, or with its own round brackets in pairs. */
export const MARKDOWN_LINK_PATTERN_BLOCK = /(!?)\[([^\]]*?)\]\(([ \t]*<[^<>\n]+>[^)\n]*|[^()\n]*(?:\([^()\n]*\)[^()\n]*)*)\)/g

export interface MarkdownDestinationBlock {
  /** As written, without `<` and `>`. */
  path: string
  /** `#heading`, or ''. */
  hash: string
  /** The title, with the space before it, or ''. */
  trailing: string
  isWrapped: boolean
}

export function parseMarkdownDestinationBlock(raw: string): MarkdownDestinationBlock | null {
  const destination = raw.trim()
  const wrapped = /^<([^<>]*)>([\s\S]*)$/.exec(destination)
  // Without brackets a space ends it for most readers, but a file name with one is written like that too.
  const plain = wrapped ? null : /^([\s\S]*?)(\s+(?:"[^"]*"|'[^']*'))?$/.exec(destination)
  const whole = (wrapped?.[1] ?? plain?.[1] ?? '').trim()
  const at = whole.indexOf('#')
  const path = (at < 0 ? whole : whole.slice(0, at)).trim()
  if (!path) return null
  return { path, hash: at < 0 ? '' : whole.slice(at), trailing: wrapped?.[2] ?? plain?.[2] ?? '', isWrapped: wrapped !== null }
}

/** The names the written path may mean: with its `%20`s read, and letter by letter for a name that has a % itself. */
export function markdownPathReadingsBlock(path: string): string[] {
  if (!path.includes('%')) return [path]
  try {
    return [...new Set([decodeURIComponent(path), path])]
  } catch {
    return [path]
  }
}

/** `path` so that it is a link where `written` was one, in the same manner. */
export function writeMarkdownPathBlock(path: string, written: MarkdownDestinationBlock): string {
  if (written.isWrapped && !/[<>#]/.test(path)) return `<${path}${written.hash}>`
  const [read] = markdownPathReadingsBlock(written.path)
  // Letters like é were written out too: all of the new name is
  const isFullyWrittenOut = read !== written.path && /[^\x20-\x7e]/.test(read)
  const next = isFullyWrittenOut
    ? path.split('/').map(encodeURIComponent).join('/')
    : path.replace(/%(?=[0-9a-f]{2})|[ ()<>#]/gi, letter => `%${letter.charCodeAt(0).toString(16).toUpperCase()}`)
  return `${next}${written.hash}`
}
