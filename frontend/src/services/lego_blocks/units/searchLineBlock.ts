import { tokenizeFullTextBlock } from './fullTextTokenizeBlock'
import { plainInlineMarkdownBlock } from './linkPreviewExcerptBlock'
import { findSearchWordMatchesBlock } from './searchHighlightTermsBlock'

export interface SearchLineBlock {
  /** The words around what was found, as they read. */
  text: string
  /** What was found in it, in lower case. */
  words: string[]
}

/** How much of the line is kept before the first word found: a row on a phone shows some 45 letters. */
const BEFORE = 24
const LONGEST = 200

/** The line of a note's text that holds the most of what was typed, the first of those; null when none does. */
export function searchLineBlock(body: string, query: string): SearchLineBlock | null {
  const words = tokenizeFullTextBlock(query)
  if (words.length === 0) return null
  let best: { line: string; count: number } | null = null
  for (const line of body.split('\n')) {
    const found = findSearchWordMatchesBlock(line, words).map(({ from, to }) => line.slice(from, to).toLowerCase())
    if (found.length === 0) continue
    const count = words.filter(word => found.some(one => one.startsWith(word))).length
    if (!best || count > best.count) best = { line, count }
    if (count === words.length) break
  }
  if (!best) return null
  // A block's own mark (`^word0`, which every text of a drawing has) is not read.
  const line = best.line.replace(/\s\^[\w-]+\s*$/, '')
  const isTableRow = line.trimStart().startsWith('|')
  const said = plainInlineMarkdownBlock(isTableRow ? line.replace(/\|/g, ' ') : line.replace(/^\s*(?:#{1,6}\s+|>\s?|(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?)/, ''))
  const matches = findSearchWordMatchesBlock(said, words)
  // Only in what is not shown, such as a link's address
  if (matches.length === 0) return null
  const cut = matches[0].from > BEFORE ? said.indexOf(' ', matches[0].from - BEFORE) + 1 : 0
  const from = cut > 0 && cut <= matches[0].from ? cut : 0
  const text = `${from > 0 ? '…' : ''}${said.slice(from, from + LONGEST)}`
  return { text, words: [...new Set(matches.map(match => said.slice(match.from, match.to).toLowerCase()))] }
}
