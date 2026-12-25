// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { useActivityChartLookBlock } from '@/components/lego_blocks/hooks/shared/useActivityChartLookBlock'
import { CHART_GUTTER_PX } from '@/components/lego_blocks/units/aiActivityColorsBlock'
import { buildEpubReaderCssBlock, DEFAULT_EPUB_READER_PREFS_BLOCK } from '@/services/lego_blocks/units/epubReaderBlock'
import { easedLineHeightBlock, isShortValueBlock, setTextGrowthBlock, textGrowthBlock } from '@/services/lego_blocks/units/systemTextSizeBlock'

describe('textGrowthBlock', () => {
  it('changes nothing at the usual size', () => {
    expect(textGrowthBlock(17)).toEqual({ size: 'usual', read: 1, text: 1, small: 1, title: 1, ease: 1 })
  })
  it('lets what is read follow the system all the way', () => {
    expect(textGrowthBlock(23).read).toBeCloseTo(23 / 17, 2)
    expect(textGrowthBlock(53).read).toBeCloseTo(53 / 17, 2)
  })
  it('stops the pages, the controls and the titles at their own limits', () => {
    expect(textGrowthBlock(53)).toMatchObject({ size: 'largest', text: 1.7, small: 1.35, title: 1.35 })
  })
  it('shrinks only what is read', () => {
    expect(textGrowthBlock(14)).toMatchObject({ size: 'small', text: 1, small: 1, title: 1, ease: 1 })
    expect(textGrowthBlock(14).read).toBeLessThan(1)
  })
  it('rows change shape from the first accessibility size on', () => {
    expect([19, 21, 23, 28, 33].map(size => textGrowthBlock(size).size)).toEqual(['large', 'large', 'large', 'largest', 'largest'])
  })
})

describe('what is read', () => {
  it('comes closer in its lines the larger it is, and never under 1.3', () => {
    expect(easedLineHeightBlock(1.75, textGrowthBlock(17).ease)).toBe(1.75)
    expect(easedLineHeightBlock(1.75, textGrowthBlock(53).ease)).toBe(1.3)
    expect(easedLineHeightBlock(1.2, 0)).toBe(1.2)
  })
  it('a book keeps its own heading sizes at the usual size only', () => {
    expect(buildEpubReaderCssBlock(DEFAULT_EPUB_READER_PREFS_BLOCK, 'original')).not.toContain('h1 {')
    expect(buildEpubReaderCssBlock(DEFAULT_EPUB_READER_PREFS_BLOCK, 'original', false, 0)).toContain('h1 { font-size: 1.09em')
  })
})

describe('isShortValueBlock', () => {
  it('knows a count or a per cent from words', () => {
    expect([7, '85%', '68'].every(isShortValueBlock)).toBe(true)
    expect(['Automatic', undefined, null].some(isShortValueBlock)).toBe(false)
  })
})

describe('what the style sheet cannot reach', () => {
  afterEach(() => setTextGrowthBlock(textGrowthBlock(17)))
  it("a chart's words and the room beside its plot grow together, while it is on the screen", () => {
    const { result } = renderHook(() => useActivityChartLookBlock())
    expect(result.current).toMatchObject({ grown: 1, gutter: CHART_GUTTER_PX })
    act(() => setTextGrowthBlock(textGrowthBlock(53)))
    expect(result.current).toMatchObject({ grown: 1.35, gutter: CHART_GUTTER_PX * 1.35 })
  })
})

describe('themes/text-size.css', () => {
  it('names no size class in a nested rule, which would stop every @apply of it', () => {
    expect(readFileSync('src/themes/text-size.css', 'utf8')).not.toMatch(/\.text-(xs|sm|base|lg|\d?xl)\b/)
  })
})
