import { describe, expect, it } from 'vitest'
import {
  baselineWordsBlock,
  baselineWpmBlock,
  groupPacerLinesBlock,
  pacerLineAtBlock,
  pacerLineIdBlock,
  pacerLineMsBlock,
  startingPacerWpmBlock,
  type PacerLineBlock,
  type PacerWordBlock,
} from '@/services/lego_blocks/units/readingPacerBlock'

// Words laid out as a reader would: 8px wide, 16px tall rows, 4px gaps.
const row = (top: number, count: number, left = 0, section = 0, column = 0): PacerWordBlock[] =>
  Array.from({ length: count }, (_, i) => ({ left: left + i * 12, top, width: 8, height: 16, key: [section, column, top] }))

describe('the reading pacer', () => {
  it('gives a line time by its words, at the pace', () => {
    expect(pacerLineMsBlock(10, 200)).toBe(3000)
    expect(pacerLineMsBlock(0, 200)).toBe(300)
    expect(pacerLineMsBlock(10, 5000)).toBe(1000) // held to 600 a minute
  })

  it('starts a little above a measured pace, else at 200', () => {
    expect(startingPacerWpmBlock(123)).toBe(135)
    expect(startingPacerWpmBlock(null)).toBe(200)
  })

  it('groups words into lines by row, and reads a column before the next', () => {
    const left = [...row(0, 5), ...row(20, 4)]
    const right = [...row(0, 3, 400, 0, 1), ...row(20, 6, 400, 0, 1)]
    const lines = groupPacerLinesBlock([...left, ...right])
    expect(lines.map(l => [l.left, l.top, l.words])).toEqual([[0, 0, 5], [0, 20, 4], [400, 0, 3], [400, 20, 6]])
    expect(lines[0].width).toBe(56)
  })

  it('keeps a word that wraps back to the left on a new line', () => {
    const lines = groupPacerLinesBlock([...row(0, 3, 100), { left: 0, top: 0, width: 8, height: 16, key: [0, 0, 0] }])
    expect(lines.length).toBe(2)
  })

  it('finds the line at a tap, or the next one below', () => {
    const lines = groupPacerLinesBlock([...row(0, 5), ...row(20, 4), ...row(40, 4)])
    expect(pacerLineAtBlock(lines, 10, 25)).toBe(1)
    expect(pacerLineAtBlock(lines, 10, 37)).toBe(2)
    expect(pacerLineAtBlock(lines, 10, 900)).toBe(2)
  })

  it('counts a baseline from its first line to the last one read, each line once, across pages', () => {
    const seen = new Map<string, PacerLineBlock>()
    const add = (lines: PacerLineBlock[]) => { for (const l of lines) seen.set(pacerLineIdBlock(l.key), l) }
    const page1 = groupPacerLinesBlock([...row(0, 10), ...row(20, 10), ...row(40, 10)])
    add(page1)
    add(page1) // seen again after a small scroll: not counted twice
    const page2 = groupPacerLinesBlock([...row(0, 7, 0, 1), ...row(20, 9, 0, 1)])
    add(page2)
    expect(baselineWordsBlock(seen, page1[1].key, page2[0].key)).toBe(10 + 10 + 7)
    expect(baselineWordsBlock(seen, page2[0].key, page1[1].key)).toBe(27)
    expect(baselineWpmBlock(600, 180_000)).toBe(200)
  })
})
