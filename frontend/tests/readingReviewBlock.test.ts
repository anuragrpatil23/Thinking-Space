import { describe, expect, it } from 'vitest'
import {
  deriveReadingReviewStatesBlock,
  dueReadingReviewsBlock,
  parseReadingReviewLogBlock,
  serializeReadingReviewLogBlock,
  type ReadingReviewEventBlock,
} from '@/services/lego_blocks/units/readingReviewBlock'

const DAY = 86_400_000
const NOON = new Date(2026, 11, 10, 12).getTime()

describe('readingReviewBlock', () => {
  it('a new mark is due the day after it is made, not the same day', () => {
    const marks = [{ key: 's/fresh', at: NOON - 2 * 3_600_000 }, { key: 's/yesterday', at: NOON - 2 * DAY }]
    expect(dueReadingReviewsBlock({ marks, events: [], now: NOON }).due).toEqual(['s/yesterday'])
  })

  it('keeping a mark sends it further away each time', () => {
    const marks = [{ key: 's/a', at: NOON - 100 * DAY }]
    const kept = (days: number[]): ReadingReviewEventBlock[] =>
      days.map((ago) => ({ key: 's/a', at: NOON - ago * DAY, grade: 'keep' as const }))
    // Kept once, two days ago: next due at +3 days, so not yet.
    expect(dueReadingReviewsBlock({ marks, events: kept([2]), now: NOON }).due).toEqual([])
    // Kept once, four days ago: due.
    expect(dueReadingReviewsBlock({ marks, events: kept([4]), now: NOON }).due).toEqual(['s/a'])
    // Kept twice, the last four days ago: next due at +7, so not yet.
    expect(dueReadingReviewsBlock({ marks, events: kept([10, 4]), now: NOON }).due).toEqual([])
  })

  it('"show less" skips a rung and "never" removes the mark for good', () => {
    const states = deriveReadingReviewStatesBlock([
      { key: 's/a', at: 1, grade: 'less' },
      { key: 's/b', at: 1, grade: 'never' },
    ])
    expect(states.get('s/a')).toMatchObject({ step: 2, never: false })
    const marks = [{ key: 's/b', at: 0 }]
    expect(dueReadingReviewsBlock({
      marks, events: [{ key: 's/b', at: NOON - 900 * DAY, grade: 'never' }], now: NOON,
    }).due).toEqual([])
  })

  it('stops at the daily limit, counting what was already reviewed today', () => {
    const marks = Array.from({ length: 30 }, (_, index) => ({ key: `s/${index}`, at: NOON - 50 * DAY }))
    const first = dueReadingReviewsBlock({ marks, events: [], now: NOON, limit: 10 })
    expect(first.due).toHaveLength(10)
    expect(first.waiting).toBe(20)

    const events = first.due.slice(0, 4).map((key) => ({ key, at: NOON - 1000, grade: 'keep' as const }))
    const later = dueReadingReviewsBlock({ marks, events, now: NOON, limit: 10 })
    expect(later.reviewedToday).toBe(4)
    expect(later.due).toHaveLength(6)
    expect(later.due.some((key) => first.due.slice(0, 4).includes(key))).toBe(false)
  })

  it('shows the same list all day', () => {
    const marks = Array.from({ length: 30 }, (_, index) => ({ key: `s/${index}`, at: NOON - 50 * DAY }))
    const morning = dueReadingReviewsBlock({ marks, events: [], now: NOON - 3 * 3_600_000 })
    const evening = dueReadingReviewsBlock({ marks, events: [], now: NOON + 6 * 3_600_000 })
    expect(evening.due).toEqual(morning.due)
  })

  it('round-trips the log and skips a corrupt line', () => {
    const events: ReadingReviewEventBlock[] = [{ key: 's/a', at: 5, grade: 'keep' }, { key: 's/b', at: 6, grade: 'never' }]
    const text = `${serializeReadingReviewLogBlock(events)}{broken\n{"key":"s/c","at":7,"grade":"maybe"}\n`
    expect(parseReadingReviewLogBlock(text)).toEqual(events)
  })
})
