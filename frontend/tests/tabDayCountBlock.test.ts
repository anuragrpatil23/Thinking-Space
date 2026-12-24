// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { shiftTabDayBlock, tabDaysBetweenBlock, tabWeekStartBlock } from '@/services/lego_blocks/units/tabDayCountBlock'

afterEach(() => vi.restoreAllMocks())

describe('counting with stored days', () => {
  it('goes by the calendar, over a month, a year and the days the clocks change', () => {
    expect([shiftTabDayBlock('2026-03-01', -1), shiftTabDayBlock('2026-12-31', 1), shiftTabDayBlock('2026-03-07', 2), shiftTabDayBlock('2026-10-24', 2)]).toEqual(['2026-02-28', '2027-01-01', '2026-03-09', '2026-10-26'])
    expect([tabDaysBetweenBlock('2026-03-07', '2026-03-09'), tabDaysBetweenBlock('2026-10-31', '2026-11-02'), tabDaysBetweenBlock('2026-12-10', '2026-12-03')]).toEqual([2, 2, -7])
    expect(tabDaysBetweenBlock(null, '2026-12-03')).toBeNaN()
  })

  it('begins the week where the region does', () => {
    vi.spyOn(Intl, 'Locale').mockImplementation(() => ({ getWeekInfo: () => ({ firstDay: 1 }) }) as unknown as Intl.Locale)
    expect(['2026-12-13', '2026-12-14', '2026-12-16'].map(tabWeekStartBlock)).toEqual(['2026-12-07', '2026-12-14', '2026-12-14'])
    vi.spyOn(Intl, 'Locale').mockImplementation(() => ({}) as unknown as Intl.Locale)
    expect(['2026-12-13', '2026-12-14', '2026-12-19'].map(tabWeekStartBlock)).toEqual(['2026-12-13', '2026-12-13', '2026-12-13'])
  })
})
