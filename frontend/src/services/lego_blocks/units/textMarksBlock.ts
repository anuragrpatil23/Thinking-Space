// The arithmetic of marked passages in a plain text: which runs of it to draw,
// and where a marked passage is now. No DOM (MarkableTextBlock.tsx draws it).

import { locateReadingQuoteBlock } from '@/services/lego_blocks/units/readingTextAnchorBlock'

export interface TextRangeBlock { start: number; end: number }

export interface TextRunBlock<M extends TextRangeBlock> {
  start: number
  text: string
  /** The marks over this run, in the order they were given. */
  marks: M[]
}

/** The text cut wherever a mark starts or ends. Marks may overlap; ones outside the text are cut to it. */
export function splitMarkedTextBlock<M extends TextRangeBlock>(text: string, marks: readonly M[]): TextRunBlock<M>[] {
  const inside = marks.filter(mark => mark.end > mark.start && mark.start < text.length && mark.end > 0)
  const cuts = [...new Set([0, text.length, ...inside.flatMap(mark => [Math.max(0, mark.start), Math.min(text.length, mark.end)])])].sort((a, b) => a - b)
  return cuts.slice(0, -1).map((start, at) => ({
    start,
    text: text.slice(start, cuts[at + 1]),
    marks: inside.filter(mark => mark.start <= start && mark.end >= cuts[at + 1]),
  }))
}

/**
 * Where a passage kept by its words is in the text now, or null when the words are gone. `near` is
 * where it was: it decides when the same words come twice. Null means "say it is not found", never
 * "delete the mark".
 */
export function findTextPassageBlock(text: string, passage: string, near?: number): TextRangeBlock | null {
  return locateReadingQuoteBlock(text, { quote: passage, start: near })
}

/** The selection without the spaces at its ends, or null when nothing is left. */
export function trimTextRangeBlock(text: string, range: TextRangeBlock): TextRangeBlock | null {
  let { start, end } = range
  while (start < end && /\s/.test(text[start])) start += 1
  while (end > start && /\s/.test(text[end - 1])) end -= 1
  return end > start ? { start, end } : null
}
