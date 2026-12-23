import { describe, expect, it } from 'vitest'
import {
  formatTabCountBlock,
  formatTabDayFromNowBlock,
  formatTabNumberBlock,
  formatTabTimeAgoBlock,
  parseTabDayBlock,
  toTabDayBlock,
} from '@/services/lego_blocks/units/tabFormatBlock'

describe('tab formatting', () => {
  const now = new Date(2026, 11, 10, 15, 0)

  it('reads a stored day as a local date and writes it back the same', () => {
    const date = parseTabDayBlock('2026-12-10')!
    expect([date.getFullYear(), date.getMonth(), date.getDate()]).toEqual([2026, 11, 10])
    expect(toTabDayBlock(date)).toBe('2026-12-10')
    expect(parseTabDayBlock('soon')).toBeNull()
    expect(parseTabDayBlock(null)).toBeNull()
  })

  it('names a day the way a person would', () => {
    expect(formatTabDayFromNowBlock('2026-12-10', now)).toBe('Today')
    expect(formatTabDayFromNowBlock('2026-12-11', now)).toBe('Tomorrow')
    expect(formatTabDayFromNowBlock('2026-12-09', now)).toBe('Yesterday')
    expect(formatTabDayFromNowBlock('2026-12-13', now)).toBe('in 3 days')
    expect(formatTabDayFromNowBlock('2026-12-04', now)).toBe('6 days ago')
    expect(formatTabDayFromNowBlock(null, now)).toBe('')
  })

  it('says how long ago a time was', () => {
    expect(formatTabTimeAgoBlock(new Date(2026, 11, 10, 14, 59, 40).toISOString(), now)).toBe('just now')
    expect(formatTabTimeAgoBlock(new Date(2026, 11, 10, 14, 48).toISOString(), now)).toBe('12 min ago')
    expect(formatTabTimeAgoBlock(new Date(2026, 11, 10, 12, 0).toISOString(), now)).toBe('3 h ago')
    expect(formatTabTimeAgoBlock(new Date(2026, 11, 9, 15, 20).toISOString(), now)).toBe('23 h ago')
    expect(formatTabTimeAgoBlock(new Date(2026, 11, 8, 15, 0).toISOString(), now)).toBe('Dec 8')
    expect(formatTabTimeAgoBlock(new Date(2026, 11, 10, 15, 1).toISOString(), now)).toBe('just now')
    expect(formatTabTimeAgoBlock('nonsense', now)).toBe('')
  })

  it('writes nothing as a dash and keeps decimals even when asked', () => {
    expect(formatTabNumberBlock(null)).toBe('—')
    expect(formatTabNumberBlock(Number.NaN)).toBe('—')
    expect(formatTabNumberBlock(72, 1, 1)).toMatch(/^72[.,]0$/)
    expect(formatTabCountBlock(1, 'book')).toBe('1 book')
    expect(formatTabCountBlock(3, 'entry', 'entries')).toBe('3 entries')
  })
})
