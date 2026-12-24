import { describe, expect, it } from 'vitest'
import type { ActivityChain } from '@/services/lego_blocks/units/aiActivityParserBlock'
import { dayPillsBlock, dayStripHoursBlock, placeDayPillsBlock } from '@/services/lego_blocks/units/aiActivityDayTimelineBlock'

const DAY = Date.parse('2026-12-07T00:00:00')
const at = (hour: number) => new Date(DAY + hour * 3_600_000).toISOString()
const chain = (project: string, from: number, to: number, more: object = {}) =>
  ({ project, startedIso: at(from), endedIso: at(to), msgCount: 2, topic: `${project} ${from}`, sessions: [{}], ...more }) as unknown as ActivityChain
const hours = (chains: ActivityChain[], more: object = {}) =>
  dayStripHoursBlock({ pills: dayPillsBlock(chains), dayStartMs: DAY, fitActive: false, nowHour: null, ...more })

describe('the day timeline', () => {
  it('draws one project at the same time as one pill, and an agent apart from the person', () => {
    const pills = dayPillsBlock([chain('Garden', 9, 11), chain('Garden', 10, 12), chain('Garden', 13, 14), chain('Garden', 9, 11, { actor: 'agent' })])
    expect(pills.map(p => [p.agent, p.chains.length, p.msgCount, p.endedIso])).toEqual([
      [false, 2, 4, at(12)], [false, 1, 2, at(14)], [true, 1, 2, at(11)],
    ])
    expect(pills[0].topic).toBe('2 parallel sessions · Garden 9')
  })

  it('covers the whole day, on past midnight while the day went on, and up to now', () => {
    expect(hours([])).toEqual({ startHour: 0, endHour: 24 })
    expect(hours([chain('Garden', 9, 26)])).toEqual({ startHour: 0, endHour: 27 })
    expect(hours([chain('Garden', 9, 10)], { nowHour: 25 })).toEqual({ startHour: 0, endHour: 26 })
    expect(hours([chain('Garden', 20, 32)])).toEqual({ startHour: 19, endHour: 33 })
    expect(hours([chain('Garden', 9, 11)], { fitActive: true })).toEqual({ startHour: 8, endHour: 12 })
  })

  it('lays what is at the same time in rows, keeps a wait’s row free, and leaves out what is not in sight', () => {
    const waits = [{ startIso: at(11), endIso: at(15), label: 'a build' }]
    const pills = dayPillsBlock([chain('Agents', 9, 11, { actor: 'agent', sessions: [{ waits }] }), chain('Garden', 10, 12), chain('Notes', 13, 14), chain('Late', 30, 31)])
    const { placed, rows } = placeDayPillsBlock({ pills, dayStartMs: DAY, startHour: 0, endHour: 24, pxPerHour: 40 })
    expect(placed.map(p => [p.pill.project, p.leftPx, p.widthPx, p.row])).toEqual([['Agents', 360, 80, 0], ['Garden', 400, 80, 1], ['Notes', 520, 40, 1]])
    expect(rows).toBe(2)
  })
})
