import { expect, it } from 'vitest'
import { insideBlock, placeNamesBlock, rectsOverlap, type LabelRect } from '@/components/lego_blocks/units/canvasLabelBlock'

const measure = (text: string) => ({ lines: [text], width: text.length * 8 })
const spot = (x: number, top: number) => ({ left: x - 20, right: x + 20, top, bottom: top + 40 })
const place = (names: Parameters<typeof placeNamesBlock>[0], dots: Array<[number, number]> = []) =>
  placeNamesBlock(names, measure, 14, 3, (r: LabelRect) => dots.filter(([x, y]) => x > r.x0 && x < r.x1 && y > r.y0 && y < r.y1).length)

it('a name stands once, just above the first of its clusters', () => {
  const placed = place([{ name: 'Areas', spots: [spot(0, 0), spot(300, 0)] }])
  expect(placed).toHaveLength(1)
  expect(placed[0]).toMatchObject({ x: 0, rect: { y1: 0 } })
})

it('goes to another of its clusters when dots or another name are in the way, then below one', () => {
  expect(place([{ name: 'Areas', spots: [spot(0, 0), spot(300, 0)] }], [[0, -8]])[0].x).toBe(300)
  expect(place([{ name: 'Areas', spots: [spot(0, 0)] }], [[0, -8]])[0].rect.y0).toBe(40)
  const [areas, journal] = place([{ name: 'Areas', spots: [spot(0, 0)] }, { name: 'Journal', spots: [spot(10, 2), spot(300, 0)] }])
  expect([areas.x, journal.x]).toEqual([0, 300])
})

it('stands beside its cluster when there is no room above or below', () => {
  const [name] = place([{ name: 'Areas', spots: [spot(0, 0)] }], [[0, -8], [0, 50]])
  expect(name.rect).toMatchObject({ x0: 20, y0: 10, y1: 30 })
})

it('with dots everywhere it takes the fewest', () => {
  expect(place([{ name: 'Areas', spots: [spot(0, 0)] }], [[0, -8], [4, -8], [0, 50], [30, 20], [40, 20], [-30, 20], [-40, 20]])[0].rect.y0).toBe(40)
})

it('gives way when it would cross another name at every spot', () => {
  const placed = place(Array.from({ length: 14 }, (_, at) => ({ name: `Project ${at}`, spots: [spot(at * 15, (at % 3) * 9)] })))
  expect(placed.length).toBeLessThan(14)
  placed.forEach((one, i) => placed.slice(i + 1).forEach(other => expect(rectsOverlap(one.rect, other.rect)).toBe(false)))
})

it('a name by the edge of what is in sight moves in, and is not cut off', () => {
  const within = { from: { x: 0, y: 0 }, to: { x: 200, y: 100 } }
  const [name] = placeNamesBlock([{ name: 'Garden plan', spots: [spot(190, 5)] }], measure, 14, 3, () => 0, within)
  expect(name.rect.x1).toBe(200)
  expect(name.rect.y0).toBe(0)
  expect(insideBlock(5, 80, 0, 100)).toBe(50)
})
