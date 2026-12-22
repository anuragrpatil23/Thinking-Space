import { describe, expect, it } from 'vitest'
import { findTextPassageBlock, splitMarkedTextBlock, trimTextRangeBlock } from '@/services/lego_blocks/units/textMarksBlock'
import { inkFromSheetBlock, inkSheetHeightBlock, inkToSheetBlock } from '@/services/lego_blocks/units/inkSheetBlock'
import { joinInkFencedBlock, splitInkFencedBlock } from '@/services/lego_blocks/units/inkFencedBlock'

describe('marked passages', () => {
  const text = 'one two three four'
  it('cuts the text at every edge and loses none of it', () => {
    const runs = splitMarkedTextBlock(text, [{ start: 4, end: 13, id: 'a' }, { start: 8, end: 99, id: 'b' }, { start: 5, end: 5, id: 'empty' }])
    expect(runs.map(run => run.text).join('')).toBe(text)
    expect(runs.map(run => [run.text, run.marks.map(mark => mark.id).join('')])).toEqual([['one ', ''], ['two ', 'a'], ['three', 'ab'], [' four', 'b']])
  })
  it('gives the whole text when nothing is marked, and nothing for no text', () => {
    expect(splitMarkedTextBlock(text, [])).toEqual([{ start: 0, text, marks: [] }])
    expect(splitMarkedTextBlock('', [])).toEqual([])
  })
  it('finds a passage after the text before it changed, the nearest of two, and says when it is gone', () => {
    expect(findTextPassageBlock(`NEW ${text}`, 'three', 8)).toEqual({ start: 12, end: 17 })
    expect(findTextPassageBlock('so and so and so', 'so', 7)?.start).toBe(7)
    expect(findTextPassageBlock(text, 'five', 3)).toBeNull()
  })
  it('drops the spaces a selection picks up', () => {
    expect(trimTextRangeBlock(text, { start: 3, end: 8 })).toEqual({ start: 4, end: 7 })
    expect(trimTextRangeBlock(text, { start: 3, end: 4 })).toBeNull()
  })
})

describe('writing on a sheet', () => {
  const drawn = { x: 100, y: 50, width: 40, height: 20, points: [[0, 0], [40, 20]] as [number, number][], pressures: [0.5, 0.7], simulatePressure: false }
  it('reads the same at another width', () => {
    const stroke = inkToSheetBlock(drawn, 500, 2.4)
    expect([stroke.x, stroke.y]).toEqual([200, 100])
    expect(inkFromSheetBlock(stroke, 500, 'red')).toMatchObject({ x: 100, y: 50, points: drawn.points })
    expect(inkFromSheetBlock(stroke, 1000, 'red')).toMatchObject({ x: 200, strokeWidth: 2.4 })
  })
  it('keeps room to go on writing, and is only as tall as the writing when read', () => {
    const low = { ...inkToSheetBlock(drawn, 1000, 2), y: 900 }
    expect(inkSheetHeightBlock([], 620)).toBe(620)
    expect(inkSheetHeightBlock([low], 620)).toBe(1180)
    expect(inkSheetHeightBlock([low], 620, true)).toBe(960)
  })
  it('goes into a note and comes back', () => {
    const stroke = inkToSheetBlock(drawn, 1000, 2.4)
    const kept = splitInkFencedBlock(joinInkFencedBlock('My answer', [stroke]))
    expect(kept.body).toBe('My answer')
    expect(kept.strokes).toEqual([stroke])
  })
})
