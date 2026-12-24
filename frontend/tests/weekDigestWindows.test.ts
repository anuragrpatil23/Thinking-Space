import { describe, expect, it } from 'vitest'
import { localDaysBetweenBlock, weekDigestWindowsBlock } from '@/services/lego_blocks/units/weekDigestWindowsBlock'

const labels = (today: string, setMode: boolean) => weekDigestWindowsBlock(today, setMode).map(w => `${w.heading}: ${w.label}`)

describe('the days "What you worked on" is about', () => {
  it('a week begins on Monday, also when today is a Sunday', () => {
    expect(labels('2026-12-24', false)).toEqual(['This week: Dec 21 – Dec 24'])
    expect(labels('2026-12-27', false)).toEqual(['This week: Dec 21 – Dec 27'])
  })

  it('a set is three days of the month, and the one before the first is the end of last month', () => {
    expect(labels('2026-12-24', true)).toEqual(['This set: Dec 22 – Dec 24', 'Previous set: Dec 19 – Dec 21'])
    expect(labels('2027-01-02', true)).toEqual(['This set: Jan 1 – Jan 2', 'Previous set: Dec 31 – Dec 31'])
    expect(labels('2026-03-01', true)[1]).toBe('Previous set: Feb 28 – Feb 28')
  })

  it('names every day of a window', () => {
    const [week] = weekDigestWindowsBlock('2026-12-23', false)
    expect(localDaysBetweenBlock(week.startMs, week.endMs)).toEqual(['2026-12-21', '2026-12-22', '2026-12-23'])
  })
})
