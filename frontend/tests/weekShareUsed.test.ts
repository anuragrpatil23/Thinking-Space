import { describe, expect, it } from 'vitest'
import { weekShareUsedBlock } from '@/services/lego_blocks/units/weekShareUsedBlock'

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

  it('counts a session only for the time it is given with, and no time twice', () => {
    const at = (minute: number) => new Date((T + minute * 60) * 1000).toISOString()
    const used = (...sessionIds: string[]) => weekShareUsedBlock(log, { since, sessionIds, now: (T + 3600) * 1000 }).percent
    expect(used(`a|${at(5)}|${at(12)}`)).toBeGreaterThan(1)
    expect(used(`a|${at(5)}|${at(12)}`) + used(`a|${at(15)}|`)).toBeCloseTo(used('a'), 5)
    expect(used(`a|${at(5)}|${at(12)}`, `A|${at(8)}|`)).toBeCloseTo(used('a'), 5)
    expect(used(`a|${at(40)}|`)).toBe(0)
  })

  it('says when nothing was measured, and when that week has ended', () => {
    expect(weekShareUsedBlock('', { since, sessionIds: ['a'], now: T * 1000 })).toMatchObject({ percent: 0, isMeasured: false, isOver: false })
    expect(weekShareUsedBlock(log, { since, sessionIds: ['a'], now: (END + 60) * 1000 }).isOver).toBe(true)
  })
})
