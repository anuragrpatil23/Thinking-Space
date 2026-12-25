import { describe, expect, it } from 'vitest'
import { scienceTipPlaceBlock, type ScienceSpotBlock } from '@/services/lego_blocks/units/scienceTipPlaceBlock'

const within = { x0: 0, x1: 600, y0: 0, y1: 300 }
const size = { width: 160, height: 80 }
const covers = ({ x, y }: { x: number; y: number }, spot: ScienceSpotBlock) => x < spot.x1 && x + size.width > spot.x0 && y < spot.y1 && y + size.height > spot.y0

describe('where the box with the figures stands', () => {
  it('is over the point at its right, and at its left where the picture ends', () => {
    expect(scienceTipPlaceBlock({ at: { x: 200, y: 150 }, size, within })).toMatchObject({ x: 218, y: 58 })
    const atEnd = scienceTipPlaceBlock({ at: { x: 590, y: 150 }, size, within })
    expect(atEnd.x + size.width).toBeLessThan(590)
  })
  it('goes where it covers least, never over the point or what must stay in sight', () => {
    const at = { x: 300, y: 150 }
    // A line that climbs to the right: over it at the right would be on the line.
    const line = Array.from({ length: 40 }, (_, step) => ({ x0: 300 + step * 6, x1: 306 + step * 6, y0: 145 - step * 3, y1: 150 - step * 3 }))
    const place = scienceTipPlaceBlock({ at, size, within, way: line })
    expect(line.some(spot => covers(place, spot))).toBe(false)
    const badge = { x0: 60, x1: 280, y0: 0, y1: 140 }
    const other = scienceTipPlaceBlock({ at, size, within, way: line, never: [badge] })
    expect(covers(other, badge)).toBe(false)
    expect(covers(other, { x0: 299, x1: 301, y0: 149, y1: 151 })).toBe(false)
  })
  it('stays where it is until another place is clearly better', () => {
    const at = { x: 300, y: 150 }
    const few = [{ x0: 320, x1: 326, y0: 100, y1: 106 }, { x0: 326, x1: 332, y0: 100, y1: 106 }]
    expect(scienceTipPlaceBlock({ at, size, within, way: few }).key).not.toBe('right above')
    expect(scienceTipPlaceBlock({ at, size, within, way: few, was: 'right above' }).key).toBe('right above')
    expect(scienceTipPlaceBlock({ at, size, within, way: few.map(one => ({ ...one, weight: 9 })), was: 'right above' }).key).not.toBe('right above')
  })
  it('stands over the plot, on the chart\'s own title, where every place in it would cover something', () => {
    const full = Array.from({ length: 60 }, (_, at) => ({ x0: at * 10, x1: at * 10 + 10, y0: 20, y1: 300 }))
    const place = scienceTipPlaceBlock({ at: { x: 300, y: 200 }, size, within: { ...within, y0: -120 }, roof: 10, way: full })
    expect(place.y + size.height).toBe(10)
  })
})
