// Finding a mark again in reflowing text (a markdown note, an article).
//
// A mark in a PDF has a place on a page. A mark in reflowing text has only its
// words, so it is anchored the way docs/contracts/HIGHLIGHTS.md asks: by the
// quote, with the offsets as a fast path and the words either side to tell two
// occurrences of the same phrase apart. Pure string work; the DOM side lives
// in ReadingTextMarksBlock.

export interface ReadingTextAnchorBlock {
  quote: string
  pre?: string
  post?: string
  start?: number
  end?: number
}

const CONTEXT_CHARS_BLOCK = 32

export function readingQuoteContextBlock(
  text: string,
  start: number,
  end: number,
): { pre: string; post: string } {
  return {
    pre: text.slice(Math.max(0, start - CONTEXT_CHARS_BLOCK), start),
    post: text.slice(end, end + CONTEXT_CHARS_BLOCK),
  }
}

/** How many characters of `expected` match walking back from `index`. */
function matchBackBlock(text: string, index: number, expected: string): number {
  let count = 0
  while (count < expected.length && index - 1 - count >= 0
    && text[index - 1 - count] === expected[expected.length - 1 - count]) count += 1
  return count
}

function matchForwardBlock(text: string, index: number, expected: string): number {
  let count = 0
  while (count < expected.length && text[index + count] === expected[count]) count += 1
  return count
}

/**
 * Where the anchored quote is in `text` now, or null when the words are gone.
 *
 * Null means orphaned, never "delete it": the document may simply not be the
 * version the mark was made on.
 */
export function locateReadingQuoteBlock(
  text: string,
  anchor: ReadingTextAnchorBlock,
): { start: number; end: number } | null {
  const { quote } = anchor
  if (!quote) return null
  if (typeof anchor.start === 'number' && typeof anchor.end === 'number'
    && text.slice(anchor.start, anchor.end) === quote) {
    return { start: anchor.start, end: anchor.end }
  }

  let best: { start: number; score: number } | null = null
  for (let index = text.indexOf(quote); index !== -1; index = text.indexOf(quote, index + 1)) {
    /* Surrounding words decide between occurrences; where they tie, the one
       nearest the place the mark was made wins. */
    const context = matchBackBlock(text, index, anchor.pre ?? '')
      + matchForwardBlock(text, index + quote.length, anchor.post ?? '')
    const distance = typeof anchor.start === 'number' ? Math.abs(index - anchor.start) : index
    const score = context * 1_000_000 - distance
    if (!best || score > best.score) best = { start: index, score }
  }
  return best ? { start: best.start, end: best.start + quote.length } : null
}
