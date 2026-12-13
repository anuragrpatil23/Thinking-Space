import { describe, expect, it } from 'vitest'
import {
  anchorDayBlock,
  calendarRangeBlock,
  dayAfterRolloverBlock,
} from '../src/services/lego_blocks/units/aiActivityRangeBlock'

describe('calendarRangeBlock', () => {
  it('follows the date it is asked on', () => {
    // 2026-12-13 is a Sunday.
    expect(calendarRangeBlock('week', '2026-12-13')).toEqual({ startIso: '2026-12-07', endIso: '2026-12-13' })
    expect(calendarRangeBlock('week', '2026-12-14')).toEqual({ startIso: '2026-12-14', endIso: '2026-12-14' })
    expect(calendarRangeBlock('lastweek', '2026-12-14')).toEqual({ startIso: '2026-12-07', endIso: '2026-12-13' })
    expect(calendarRangeBlock('month', '2027-01-01')).toEqual({ startIso: '2027-01-01', endIso: '2027-01-01' })
  })
  it('leaves a custom pick alone', () => {
    expect(calendarRangeBlock('custom', '2026-12-13')).toBeNull()
  })
})

describe('dayAfterRolloverBlock', () => {
  const week = { startIso: '2026-12-06', endIso: '2026-12-12' }
  const roll = (selected: string | null, range = week) =>
    dayAfterRolloverBlock(selected, '2026-12-11', '2026-12-12', range)

  it('moves a card that was on today to the new today', () => {
    expect(roll('2026-12-11')).toBe('2026-12-12')
  })
  it('keeps a day picked on purpose, and an empty selection', () => {
    expect(roll('2026-12-09')).toBe('2026-12-09')
    expect(roll(null)).toBeNull()
  })
  it('drops a picked day the range has moved past', () => {
    expect(roll('2026-12-05')).toBe('2026-12-12')
  })
  it('stays inside a range with fixed dates', () => {
    expect(roll('2026-12-11', { startIso: '2026-12-01', endIso: '2026-12-11' })).toBe('2026-12-11')
    expect(anchorDayBlock('2026-12-12', { startIso: '2026-12-20', endIso: '2026-12-25' })).toBe('2026-12-20')
  })
})
