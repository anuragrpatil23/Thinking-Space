// The reading pacer's rules, apart from any screen: how long a line gets at a
// pace, how words on screen become lines, and how a timed baseline is counted.
//
// A pacer that moves at a fixed time per line rushes long lines and drags on
// short ones, so a line gets time in proportion to its words. Lines are found
// from the words themselves (each word's box, in reading order), which is the
// one thing a PDF's text layer, a book's page and a note's editor all have.

export interface PacerBoxBlock { left: number; top: number; width: number; height: number }

/** Where a line sits in its document, comparable across scrolls and page
 *  turns: [section, column, offset down the column]. */
export type PacerKeyBlock = [number, number, number]

export interface PacerWordBlock extends PacerBoxBlock { key: PacerKeyBlock }

export interface PacerLineBlock extends PacerBoxBlock { words: number; key: PacerKeyBlock }

export const PACER_MIN_WPM = 80
export const PACER_MAX_WPM = 600
export const PACER_DEFAULT_WPM = 200
/** The pace starts this far above a measured baseline: a gentle push. */
export const PACER_PUSH = 1.1
/** A baseline lasts this long unless stopped sooner. */
export const PACER_BASELINE_MS = 3 * 60_000
/** A baseline shorter than this says more about the moment than the pace. */
export const PACER_BASELINE_MIN_MS = 60_000
/** Nor do fewer words than this. */
export const PACER_BASELINE_MIN_WORDS = 40
/** With no key, tap or wheel for this long the pacer pauses itself: its own
 *  scrolling must never keep a reading sitting open (DERIVATION.md), and this
 *  is the reading tracker's own ceiling for one quiet gap. */
export const PACER_UNATTENDED_MS = 5 * 60_000

export const clampPacerWpmBlock = (wpm: number) => Math.round(Math.min(PACER_MAX_WPM, Math.max(PACER_MIN_WPM, wpm)))

/** Time a line is held at a pace, ms. A line of no counted words (a lone
 *  number, a dash) still gets one word's time. */
export const pacerLineMsBlock = (words: number, wpm: number) => (Math.max(1, words) * 60_000) / clampPacerWpmBlock(wpm)

/** The pace to start at: a measured baseline with the push, else the default. */
export const startingPacerWpmBlock = (baselineWpm: number | null | undefined) =>
  baselineWpm && baselineWpm > 0 ? clampPacerWpmBlock(baselineWpm * PACER_PUSH) : PACER_DEFAULT_WPM

export function comparePacerKeysBlock(a: PacerKeyBlock, b: PacerKeyBlock): number {
  return a[0] - b[0] || a[1] - b[1] || a[2] - b[2]
}

/**
 * Words, in reading order, into lines. A word joins the line before it when it
 * sits on the same row (its middle within the line's height) and follows on
 * (not far back to the left, not a column's gap to the right). Reading order
 * rather than position alone, so a two-column page reads one column, then the
 * next, and never one row across both.
 */
export function groupPacerLinesBlock(words: PacerWordBlock[]): PacerLineBlock[] {
  const lines: PacerLineBlock[] = []
  let line: PacerLineBlock | null = null
  for (const word of words) {
    if (word.width <= 0 || word.height <= 0) continue
    const middle = word.top + word.height / 2
    const right = line ? line.left + line.width : 0
    const sameRow = line !== null && middle > line.top && middle < line.top + line.height
    const follows = line !== null && word.left >= right - line.height && word.left - right < line.height * 3
    if (line && sameRow && follows) {
      const top = Math.min(line.top, word.top)
      const bottom = Math.max(line.top + line.height, word.top + word.height)
      line.width = Math.max(right, word.left + word.width) - line.left
      line.top = top
      line.height = bottom - top
      line.words += 1
    } else {
      line = { left: word.left, top: word.top, width: word.width, height: word.height, words: 1, key: word.key }
      lines.push(line)
    }
  }
  return lines
}

/** The line at a point, or the nearest one below it. */
export function pacerLineAtBlock(lines: PacerLineBlock[], x: number, y: number): number {
  const hit = lines.findIndex(l => y >= l.top && y <= l.top + l.height && x >= l.left - 40 && x <= l.left + l.width + 40)
  if (hit >= 0) return hit
  const below = lines.findIndex(l => l.top + l.height / 2 >= y)
  return below >= 0 ? below : lines.length - 1
}

/** One identity per line seen, so a line counted on one scroll is not counted
 *  again on the next. Offsets are rounded to absorb sub-pixel layout. */
export const pacerLineIdBlock = (key: PacerKeyBlock) => `${key[0]}:${key[1]}:${Math.round(key[2] / 4)}`

/** The lines read in a baseline: every line seen from the first to the last
 *  one read, both included, in document order. */
export function baselineWordsBlock(seen: Map<string, PacerLineBlock>, from: PacerKeyBlock, to: PacerKeyBlock): number {
  const [start, end] = comparePacerKeysBlock(from, to) <= 0 ? [from, to] : [to, from]
  let words = 0
  for (const line of seen.values()) {
    if (comparePacerKeysBlock(line.key, start) >= 0 && comparePacerKeysBlock(line.key, end) <= 0) words += line.words
  }
  return words
}

export const baselineWpmBlock = (words: number, ms: number) => (ms > 0 ? Math.round(words / (ms / 60_000)) : 0)
