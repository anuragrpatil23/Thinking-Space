// A long note cut into pieces that can be parsed one by one and read as if parsed whole.

/** About three screens of prose: some 20 ms of parsing on a new Mac, some 100 on an old one. */
export const MARKDOWN_PIECE_CHARS = 12_000

const HEADING = /^#{1,6}(?:[ \t]|$)/
const FENCE = /^\s*(`{3,}|~{3,})(.*)$/
const DEFINITION = /^ {0,3}\[(?!\^)[^\]]+\]:[ \t]*\S.*$/
const FOOTNOTE = /\[\^[^\]\s]+\]/
// HTML that runs on over blank lines until it is closed.
const RAW_HTML: [RegExp, RegExp][] = [
  [/^ {0,3}<!--/, /-->/],
  [/^ {0,3}<(?:pre|script|style|textarea)(?:[\s>]|$)/i, /<\/(?:pre|script|style|textarea)>/i],
  [/^ {0,3}<(?:\?|!)/, />/],
]

/**
 * Joined, the pieces are the text. A piece begins at a heading at the start of a line, after a blank
 * one: that closes every list, quote, table and paragraph before it, so nothing is torn. Not inside a
 * code fence, display math or raw HTML. A note with footnotes stays whole, for they are numbered and
 * listed over all of it; so does one whose links are defined elsewhere in it.
 */
export function markdownPiecesBlock(markdown: string, size = MARKDOWN_PIECE_CHARS): string[] {
  if (markdown.length <= size || FOOTNOTE.test(markdown)) return [markdown]
  const pieces: string[] = []
  let from = 0
  let at = 0
  let afterBlank = false
  let closes: ((line: string) => boolean) | null = null
  for (const line of markdown.split('\n')) {
    if (closes) {
      if (closes(line)) closes = null
    } else {
      if (afterBlank && at - from >= size && HEADING.test(line)) {
        pieces.push(markdown.slice(from, at))
        from = at
      }
      const fence = FENCE.exec(line)
      const html = RAW_HTML.find(([opens]) => opens.test(line))
      if (fence && !(fence[1][0] === '`' && fence[2].includes('`'))) {
        const mark = fence[1]
        closes = (next) => {
          const end = next.trim()
          return end.length >= mark.length && end === mark[0].repeat(end.length)
        }
      } else if (/^\s*\$\$[^$]*$/.test(line)) {
        closes = (next) => /^\s*\$\$+\s*$/.test(next)
      } else if (html) {
        if (!html[1].test(line)) closes = (next) => html[1].test(next)
      } else if (DEFINITION.test(line)) {
        return [markdown]
      }
    }
    afterBlank = line.trim() === ''
    at += line.length + 1
  }
  pieces.push(markdown.slice(from))
  return pieces
}
