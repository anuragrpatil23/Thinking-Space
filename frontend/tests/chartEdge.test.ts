import { describe, expect, it } from 'vitest'
import { chartEdgePlacesBlock, chartStripRoomBlock } from '@/services/lego_blocks/units/chartEdgeBlock'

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
})
