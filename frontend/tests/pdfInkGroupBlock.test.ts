import { expect, it } from 'vitest'
import { pageQuadPointsBlock } from '@/services/lego_blocks/units/pdfAnnotationGeometryBlock'
import { growPdfInkGroupBlock, startPdfInkGroupBlock } from '@/services/lego_blocks/units/pdfInkGroupBlock'

const stroke = (x: number, at: number, { page = 1, quote = '' } = {}) =>
  startPdfInkGroupBlock(page, [{ x, y: 100 }, { x: x + 10, y: 120 }], quote, at)

it('strokes made close together are one word, with the words first marked', () => {
  const grown = growPdfInkGroupBlock(stroke(0, 1000), stroke(30, 2000, { quote: 'first' }))
  expect(grown).toMatchObject({ at: 2000, quote: 'first', box: [0, 100, 40, 120] })
  expect(grown?.strokes).toHaveLength(2)
  expect(growPdfInkGroupBlock(grown!, stroke(60, 3000, { quote: 'second' }))?.quote).toBe('first')
})

it('a stroke later, further off or on another page starts its own', () => {
  expect(growPdfInkGroupBlock(stroke(0, 1000), stroke(0, 2500))).toBeNull()
  expect(growPdfInkGroupBlock(stroke(0, 1000), stroke(59, 1100))).toBeNull()
  expect(growPdfInkGroupBlock(stroke(0, 1000), stroke(0, 1100, { page: 2 }))).toBeNull()
})

it('the quads of a selection are the page\'s own, one per line', () => {
  const geometry = { naturalWidth: 600, naturalHeight: 800, scale: 2, crop: { left: 0, top: 0, right: 0, bottom: 0 } }
  const line = { left: 110, top: 220, width: 100, height: 20 }
  /* The browser reports the taller selection box of a line as well. */
  expect(pageQuadPointsBlock([line, { ...line, top: 218, height: 24 }], { left: 10, top: 20 }, geometry))
    .toEqual([50, 701, 100, 701, 50, 689, 100, 689])
})
