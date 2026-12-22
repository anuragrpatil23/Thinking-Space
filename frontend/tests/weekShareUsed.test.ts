import { describe, expect, it } from 'vitest'
import { weekShareUsedBlock } from '@/services/lego_blocks/units/weekShareUsedBlock'
import { weekShareInBlock, writeWeekShareBlock } from '@/services/lego_blocks/units/threadPostBlock'

const T = Date.UTC(2026, 11, 22, 12) / 1000
const END = T + 3 * 24 * 3600
const row = (minute: number, sid: string, weekly: number, cost: number) => JSON.stringify({ t: T + minute * 60, sid, sd: weekly, sdr: END, fh: null, fhr: null, cost, model: 'm' })
const since = new Date(T * 1000).toISOString()

describe('how much of the week was used', () => {
  const log = [row(-20, 'a', 10, 1), row(-10, 'a', 12, 2), row(0, 'a', 12, 2), row(1, 'b', 12, 1), row(10, 'a', 15, 4), row(20, 'b', 20, 5), row(30, 'a', 21, 4.5)].join('\n')

  it('counts only the given sessions, and only since', () => {
    const used = (sessionIds: string[]) => weekShareUsedBlock(log, { since, sessionIds, now: (T + 3600) * 1000 })
    expect(used(['a', 'b']).percent).toBeCloseTo(9, 5)
    expect(used(['A']).percent + used(['b']).percent).toBeCloseTo(9, 5)
    expect(used(['a']).percent).toBeGreaterThan(2.9)
    expect(used([])).toEqual({ percent: 0, isMeasured: true, endsAt: new Date(END * 1000).toISOString(), isOver: false })
  })

  it('says when nothing was measured, and when that week has ended', () => {
    expect(weekShareUsedBlock('', { since, sessionIds: ['a'], now: T * 1000 })).toMatchObject({ percent: 0, isMeasured: false, isOver: false })
    expect(weekShareUsedBlock(log, { since, sessionIds: ['a'], now: (END + 60) * 1000 }).isOver).toBe(true)
  })
})

describe('a share of the week, as the person gives it', () => {
  const post = (text: string, session: string | null = null, at = '1') => ({ text, session, at })
  it('is their last word on it, and never a session\'s', () => {
    const given = post(writeWeekShareBlock({ to: 'my-app-coordinator', share: 10 }))
    expect(weekShareInBlock([given, post('Thanks'), post(writeWeekShareBlock({ to: 'my-app-coordinator', share: 90 }), 'w-a')])).toEqual({ to: 'my-app-coordinator', share: 10, at: '1' })
    expect(weekShareInBlock([given, post('@my-app-coordinator work through #ideas with 20 % of the week', null, '2')])).toMatchObject({ share: 20, at: '2' })
    expect(weekShareInBlock([given, post(writeWeekShareBlock({ to: 'my-app-coordinator', share: null }))])).toBeNull()
    expect(weekShareInBlock([post('@x Work through #ideas with 900% of this week.')])).toBeNull()
  })
})
