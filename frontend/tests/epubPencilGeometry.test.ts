import { describe, expect, it } from 'vitest'
import {
  EPUB_INK_SCALE_BLOCK,
  fromEpubInkUnitsBlock,
  toEpubInkUnitsBlock,
} from '@/components/lego_blocks/units/epubPencilGeometryBlock'
import { readingTitleFromPathBlock } from '@/services/lego_blocks/units/thinkingspaceReadingParserBlock'
import { isReadingSource } from '@/services/lego_blocks/units/aiActivityParserBlock'

describe('EPUB ink is kept relative to its block', () => {
  const origin = { left: 40, top: 120, width: 500 }
  const stroke = [{ x: 40, y: 120 }, { x: 290, y: 145 }, { x: 10, y: 100 }]

  it('measures a stroke in thousandths of the block width from its top-left', () => {
    const units = toEpubInkUnitsBlock(stroke, origin)
    expect(units[0]).toEqual({ x: 0, y: 0 })
    expect(units[1]).toEqual({ x: 500, y: 50 })
    /* A margin note left of the block is negative, not clipped. */
    expect(units[2]).toEqual({ x: -60, y: -40 })
    expect(EPUB_INK_SCALE_BLOCK).toBe(1000)
  })

  it('round-trips, and scales with the block when the text reflows', () => {
    const units = toEpubInkUnitsBlock(stroke, origin)
    expect(fromEpubInkUnitsBlock(units, origin)).toEqual(stroke)
    const wider = fromEpubInkUnitsBlock(units, { left: 0, top: 0, width: 1000 })
    expect(wider[1]).toEqual({ x: 500, y: 50 })
  })
})

describe('EPUB reading attention', () => {
  it('is a reading source of its own, titled without the extension', () => {
    expect(isReadingSource('reading-epub')).toBe(true)
    expect(readingTitleFromPathBlock('Books/The Art of Doing.epub')).toBe('The Art of Doing')
  })
})
