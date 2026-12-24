import { expect, it } from 'vitest'
import { crowdNameBlock, placeRegionLabelsBlock, rectsOverlap } from '@/components/lego_blocks/units/canvasLabelBlock'

const measure = (text: string) => ({ lines: [text], width: text.length * 8 })
const place = (regions: Array<[string, number, number]>) => placeRegionLabelsBlock(regions.map(([label, x, bottom]) => ({ label, x, bottom })), measure, 14, 3)

it('folders on one spot of the graph share one name, and one that stands apart keeps its own', () => {
  const placed = place([['Areas / Garden', 0, 0], ['Journal / March', 900, 0], ['Areas / Bread', 10, 6], ['Areas / Tides', -8, -5]])
  expect(placed.map(({ lines }) => lines[0])).toEqual(['Areas, 3 folders', 'Journal / March'])
  expect(placed[0].rect.y1).toBe(-2)
})

it('never leaves two names over each other, also when a shared name reaches a third', () => {
  const placed = place(Array.from({ length: 14 }, (_, at) => [`${at % 2 ? 'Areas' : 'Journal'} / ${at}`, at * 45, (at % 3) * 9]))
  placed.forEach((one, i) => placed.slice(i + 1).forEach(other => expect(rectsOverlap(one.rect, other.rect)).toBe(false)))
})

it('folders of different projects go by the largest', () => {
  expect(crowdNameBlock(['Areas / Garden', 'Journal / March', 'Letters'])).toBe('Areas / Garden and 2 more')
})
