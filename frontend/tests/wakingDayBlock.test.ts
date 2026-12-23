// A day runs from waking up to waking up. Times are UTC hours after a Monday midnight.
import { afterEach, describe, expect, it } from 'vitest'
import { setWakingTimesBlock, wakingDayBlock, wakingTimesBlock, writingSpansBlock } from '@/services/lego_blocks/units/wakingDayBlock'
import { isoDayLocalBlock } from '@/services/lego_blocks/units/localDateBlock'
import { parseNativeAiSession } from '@/services/lego_blocks/units/nativeAiSessionParserBlock'
import { buildChains } from '@/services/lego_blocks/units/aiActivityParserBlock'

const T0 = new Date(2026, 0, 5).getTime()
const h = (hours: number) => T0 + hours * 3_600_000
const span = (from: number, to: number): [number, number] => [h(from), h(to)]
const wakings = (...spans: Array<[number, number]>) => wakingTimesBlock(spans).map(ms => (ms - T0) / 3_600_000)

describe('waking up', () => {
  it('is the end of the long break nearest to a day after the last one', () => {
    expect(wakings(span(8, 25), span(32, 48), span(56, 60))).toEqual([8, 32, 56])
  })
  it('is not the end of an afternoon away, though that was longer than the night', () => {
    // up at 5:30 after 5.2 h of sleep, away from 17:15 to 23:35 (6.3 h), up again at 10:12
    expect(wakings(span(-18, 0.3), span(5.5, 17.25), span(23.6, 23.7), span(34.2, 39))).toEqual([-18, 5.5, 34.2])
  })
  it('does not come with a nap, nor in a night without sleep', () => {
    expect(wakings(span(8, 14), span(17, 25), span(32, 40))).toEqual([8, 32])
    expect(wakings(span(8, 30), span(31, 47), span(56, 60))).toEqual([8, 56])
  })
  it('follows someone to another time zone, and over days without a word', () => {
    expect(wakings(span(19, 37), span(43, 61), span(83, 97), span(102, 110))).toEqual([19, 43, 83, 102])
    expect(wakings(span(8, 20), span(100, 110))).toEqual([8, 100])
  })
})

describe('the day of a moment', () => {
  afterEach(() => setWakingTimesBlock([]))
  it('is the day of the last waking up, also past midnight and for work that goes on in the night', () => {
    setWakingTimesBlock([h(8), h(33)])
    expect([9, 25, 32.9].map(at => wakingDayBlock(h(at)))).toEqual(['2026-01-05', '2026-01-05', '2026-01-05'])
    expect(wakingDayBlock(h(33))).toBe('2026-01-06')
  })
  it('starts at 06:00 where no message says', () => {
    expect(wakingDayBlock(h(29))).toBe('2026-01-05')
    expect(wakingDayBlock(h(31))).toBe('2026-01-06')
    setWakingTimesBlock([h(8)])
    expect(wakingDayBlock(h(24 * 4 + 12))).toBe(isoDayLocalBlock(h(24 * 4 + 12)))
  })
})

describe('a session worked in before and after a night', () => {
  afterEach(() => setWakingTimesBlock([]))
  const SID = '33333333-3333-4333-8333-333333333333'
  const line = (type: string, at: number, content: unknown, extra = {}) =>
    JSON.stringify({ type, sessionId: SID, cwd: '/w/garden', timestamp: new Date(h(at)).toISOString(), uuid: `u${at}`, message: { content }, ...extra })
  it('has a sitting on each day, also when what was left running filled the night', () => {
    const night = Array.from({ length: 16 }, (_, i) => line('assistant', 23.5 + i / 2, []))
    const rows = parseNativeAiSession({ source: 'claude', relPath: `g/${SID}.jsonl`, mtime: 1, text: [
      line('user', 8, 'morning'), line('assistant', 8.5, []), line('user', 23, 'run all of it'), ...night, line('user', 31.5, 'and now?'), line('assistant', 32, []),
    ].join('\n') })
    setWakingTimesBlock(wakingTimesBlock(writingSpansBlock(rows)))
    expect(rows.map(r => wakingDayBlock(r.startedIso))).toEqual(['2026-01-05', '2026-01-05', '2026-01-06'])
    expect(buildChains(rows).map(c => wakingDayBlock(c.startedIso))).toEqual(['2026-01-06', '2026-01-05', '2026-01-05'])
  })
})
