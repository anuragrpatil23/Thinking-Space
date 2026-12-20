// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { appLocaleBlock, readRegionFormatBlock, setRegionFormatBlock } from '@/services/lego_blocks/units/regionFormatBlock'
import { formatTabDayBlock, formatTabNumberBlock } from '@/services/lego_blocks/units/tabFormatBlock'

describe('the region for dates and numbers', () => {
  beforeEach(() => { localStorage.clear(); setRegionFormatBlock('auto') })

  it("follows the device until one is chosen", () => {
    expect(readRegionFormatBlock()).toBe('auto')
    expect(appLocaleBlock()).toBeUndefined()
  })

  it('the kit writes numbers and days in the chosen region', () => {
    setRegionFormatBlock('en-IN')
    expect(formatTabNumberBlock(1234567.5, 2)).toBe('12,34,567.5')
    expect(formatTabDayBlock('2026-12-10', new Date(2026, 0, 1))).toBe('10 Dec')
    setRegionFormatBlock('en-US')
    expect(formatTabNumberBlock(1234567.5, 2)).toBe('1,234,567.5')
    expect(formatTabDayBlock('2026-12-10', new Date(2026, 0, 1))).toBe('Dec 10')
  })

  it('ignores a stored value it does not know', () => {
    localStorage.setItem('ltm-region-format', 'xx-YY')
    setRegionFormatBlock(readRegionFormatBlock())
    expect(readRegionFormatBlock()).toBe('auto')
  })
})
