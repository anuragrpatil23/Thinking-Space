// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { clockTimeBlock } from '@/services/lego_blocks/units/localDateBlock'
import { setRegionFormatBlock } from '@/services/lego_blocks/units/regionFormatBlock'
import {
  formatTabCountBlock,
  formatTabDayFromNowBlock,
  formatTabDayInSentenceBlock,
  formatTabDayTimeBlock,
  formatTabFullTimeBlock,
  formatTabHourBlock,
  formatTabMoneyBlock,
  formatTabNumberBlock,
  formatTabTimeAgoBlock,
  formatTabTimeBlock,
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
    expect(['2026-12-10', '2026-12-09', '2026-12-13', '2026-10-02'].map(day => formatTabDayInSentenceBlock(day, now))).toEqual(['today', 'yesterday', 'in 3 days', 'Oct 2'])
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
    expect(formatTabMoneyBlock(1050, 'USD')).toBe('$1,050.00')
    expect(formatTabMoneyBlock(1050, 'EUR', 0)).toBe('€1,050')
    expect(formatTabMoneyBlock(1050, 'JPY')).toBe('¥1,050')
    expect(formatTabNumberBlock(Number.NaN)).toBe('—')
    expect(formatTabNumberBlock(72, 1, 1)).toMatch(/^72[.,]0$/)
    expect(formatTabCountBlock(1, 'book')).toBe('1 book')
    expect(formatTabCountBlock(3, 'entry', 'entries')).toBe('3 entries')
  })
})

describe('when something was said', () => {
  const now = new Date(2026, 11, 23, 0, 5)
  const plain = (text: string) => text.replace(/\u202f/g, ' ')

  it('has its day unless that is today, and its year unless that is this one', () => {
    const said = (...at: [number, number, number, number, number]) => plain(formatTabDayTimeBlock(new Date(...at).toISOString(), now))
    expect(said(2026, 11, 23, 0, 1)).toBe('12:01 AM')
    // Six minutes ago, and yesterday all the same.
    expect(said(2026, 11, 22, 23, 59)).toBe('Yesterday, 11:59 PM')
    expect(said(2026, 11, 17, 16, 1)).toBe('Dec 17, 4:01 PM')
    expect(said(2025, 11, 17, 16, 1)).toBe('Dec 17, 2025, 4:01 PM')
    expect(plain(formatTabDayTimeBlock(new Date(2025, 11, 31, 16, 1), new Date(2026, 0, 1, 9, 0)))).toBe('Yesterday, 4:01 PM')
    expect(formatTabDayTimeBlock('nonsense', now)).toBe('')
  })

  it('is written in full for a tooltip', () => {
    expect(plain(formatTabFullTimeBlock(new Date(2026, 11, 17, 16, 1)))).toBe('Thursday, December 17, 2026 at 4:01 PM')
    expect(formatTabFullTimeBlock('nonsense')).toBe('')
  })
})

describe('clock times follow the region in Settings', () => {
  afterEach(() => setRegionFormatBlock('auto'))
  const evening = new Date(2026, 11, 22, 21, 30)

  it('counts to 12 or to 24', () => {
    setRegionFormatBlock('en-US')
    expect(formatTabTimeBlock(evening).replace(/\s/g, ' ')).toBe('9:30 PM')
    expect([formatTabTimeBlock(evening, true), formatTabHourBlock(0), formatTabHourBlock(12), formatTabHourBlock(25)]).toEqual(['9:30p', '12a', '12p', '1a'])
    setRegionFormatBlock('de-DE')
    expect([formatTabTimeBlock(evening), formatTabTimeBlock(evening, true), formatTabHourBlock(0), formatTabHourBlock(25)]).toEqual(['21:30', '21:30', '0', '1'])
    expect(formatTabTimeBlock('not a time')).toBe('')
  })

  it('leaves the time in stored text as it is', () => {
    setRegionFormatBlock('de-DE')
    expect(clockTimeBlock(evening.toISOString())).toBe('9:30pm')
  })
})
