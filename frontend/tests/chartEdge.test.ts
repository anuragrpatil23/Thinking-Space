import { describe, expect, it } from 'vitest'
import { chartCalloutPlacesBlock, chartEdgePlacesBlock, chartNotesShownBlock, chartSpanWordsPlaceBlock, chartStripRoomBlock } from '@/services/lego_blocks/units/chartEdgeBlock'

describe('words around a chart', () => {
  it('keeps the first in its place; the others make way, in the order of their amounts', () => {
    expect(chartEdgePlacesBlock([{ at: 50, height: 20 }, { at: 55, height: 10 }, { at: 48, height: 10 }], 0, 100)).toEqual([50, 67, 33])
    // Two above it that would touch each other too: neither goes below.
    expect(chartEdgePlacesBlock([{ at: 50, height: 20 }, { at: 45, height: 20 }, { at: 40, height: 10 }, { at: 90, height: 10 }], 0, 100)).toEqual([50, 28, 11, 90])
  })
  it('stays between the edges, and leaves out the last ones when there is no room', () => {
    expect(chartEdgePlacesBlock([{ at: 40, height: 20 }, { at: 30, height: 20 }, { at: 2, height: 4 }], 0, 60)).toEqual([40, 18, 2])
    expect(chartEdgePlacesBlock([{ at: 2, height: 20 }, { at: 5, height: 20 }, { at: 5, height: 20 }], 0, 44)).toEqual([10, 32, null])
  })
  it('drops the notes of a row of marks, then their letters', () => {
    expect([[0, 40, 90], [0, 25, 90], [0, 9], [5], []].map(chartStripRoomBlock)).toEqual(['full', 'marks', 'dots', 'full', 'full'])
  })
  it('writes each note that clears the one before', () => {
    expect(chartNotesShownBlock([{ at: 0, width: 20 }, { at: 15, width: 20 }, { at: 40, width: 20 }])).toEqual([true, false, true])
  })
  it('puts a dot\'s words where nothing is, the first ones first, and none where there is no room', () => {
    const plot = { left: 0, top: 0, width: 200, height: 100 }
    const dot = (x: number, y: number) => ({ x, y, width: 60, height: 20 })
    expect(chartCalloutPlacesBlock([dot(100, 50), dot(104, 48), dot(10, 90)], plot).map(place => place && [place.side, place.left])).toEqual([['left', 31], ['right', 113], ['right', 19]])
    expect(chartCalloutPlacesBlock([dot(20, 10)], { ...plot, width: 40 })).toEqual([null])
    // The chart's own line runs where the first choice would be
    expect(chartCalloutPlacesBlock([dot(100, 50)], plot, [{ x: 60, y: 40 }])[0]).toMatchObject({ side: 'right', isFar: false })
  })
  it('writes a block\'s words where the line does not run: at its other end, higher, or a name not at all', () => {
    const [block, words] = [{ left: 0, right: 100 }, { top: 40, width: 30, height: 10 }]
    const place = (avoid: Array<{ x: number; y: number }>, isTitle: boolean) => { const box = chartSpanWordsPlaceBlock(block, words, avoid, [], { isTitle, top: 0 }); return box && [box.left, box.top] }
    expect(place([], true)).toEqual([0, 40])
    expect(place([{ x: 10, y: 45 }], false)).toEqual([70, 40])
    const both = [{ x: 10, y: 45 }, { x: 80, y: 45 }]
    expect(place(both, true)).toEqual([0, 28])
    expect(place(both, false)).toBeNull()
  })
})
