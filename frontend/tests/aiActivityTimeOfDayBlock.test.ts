import { describe, expect, it } from 'vitest'
import { timeOfDaySegmentsBlock } from '@/services/lego_blocks/units/aiActivityTimeOfDayBlock'

const at = (day: string, hh: number, mm = 0) => {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y, m - 1, d, hh, mm).toISOString()
}
const s = (startedIso: string, endedIso: string, project = 'F9', topic = 't') => ({ startedIso, endedIso, project, topic })

describe('timeOfDaySegmentsBlock', () => {
  const days = ['2026-10-13', '2026-10-14']

  it('places a session on its day in minutes after midnight', () => {
    const out = timeOfDaySegmentsBlock(days, [s(at('2026-10-13', 9), at('2026-10-13', 10, 30))])
    expect(out.get('2026-10-13')).toMatchObject([{ startMin: 540, endMin: 630 }])
    expect(out.get('2026-10-14')).toEqual([])
  })

  it('splits a session across midnight into both rows', () => {
    const out = timeOfDaySegmentsBlock(days, [s(at('2026-10-13', 23), at('2026-10-14', 1))])
    expect(out.get('2026-10-13')).toMatchObject([{ startMin: 1380, endMin: 1440 }])
    expect(out.get('2026-10-14')).toMatchObject([{ startMin: 0, endMin: 60 }])
  })

  it('keeps a zero-span session as a tick on its own day only', () => {
    const t = at('2026-10-14', 8)
    const out = timeOfDaySegmentsBlock(days, [s(t, t)])
    expect(out.get('2026-10-14')).toMatchObject([{ startMin: 480, endMin: 480 }])
    expect(out.get('2026-10-13')).toEqual([])
  })

  it('drops noise buckets and honours the project filter', () => {
    const out = timeOfDaySegmentsBlock(
      days,
      [s(at('2026-10-13', 9), at('2026-10-13', 10), '[auto-commit]'), s(at('2026-10-13', 11), at('2026-10-13', 12), 'sfdl')],
      'F9',
    )
    expect(out.get('2026-10-13')).toEqual([])
  })
})

import { packTimeOfDayRowBlock } from '@/services/lego_blocks/units/aiActivityTimeOfDayBlock'

const seg = (startMin: number, endMin: number, project = 'F9') => ({
  startMin, endMin, project, topic: 't', startIso: String(startMin), endIso: String(endMin),
})

describe('packTimeOfDayRowBlock', () => {
  it('fuses same-project segments separated by a short gap', () => {
    const { items, lanes } = packTimeOfDayRowBlock([seg(60, 120), seg(125, 180)])
    expect(lanes).toBe(1)
    expect(items).toMatchObject([{ startMin: 60, endMin: 180, lane: 0 }])
  })

  it('keeps a real break as two blocks', () => {
    expect(packTimeOfDayRowBlock([seg(60, 120), seg(150, 180)]).items).toHaveLength(2)
  })

  it('moves an overlapping project to a second lane instead of drawing over it', () => {
    const { items, lanes } = packTimeOfDayRowBlock([seg(60, 200, 'a'), seg(100, 150, 'b'), seg(210, 260, 'c')])
    expect(lanes).toBe(2)
    expect(items.map(i => [i.project, i.lane])).toEqual([['a', 0], ['b', 1], ['c', 0]])
  })
})

import { timeOfDayTotalsBlock } from '@/services/lego_blocks/units/aiActivityTimeOfDayBlock'

describe('timeOfDayTotalsBlock', () => {
  it('counts overlapping time once per key and once per day', () => {
    const byDay = new Map([
      ['d1', [seg(0, 60, 'a'), seg(30, 90, 'b'), seg(120, 150, 'a')]],
      ['d2', [seg(0, 30, 'a')]],
    ])
    const kind = (p: string) => (p === 'a' ? 'building' : 'thinking')
    const totals = timeOfDayTotalsBlock(byDay, kind)
    expect(totals.byDay.get('d1')).toBe(120) // 0–90 ∪ 120–150
    expect(totals.byKey.get('building')).toBe(60 + 30 + 30)
    expect(totals.byKey.get('thinking')).toBe(60)
  })

  it('merges two parallel sessions of the same key', () => {
    const totals = timeOfDayTotalsBlock(new Map([['d', [seg(0, 60, 'a'), seg(0, 60, 'c')]]]), () => 'building')
    expect(totals.byKey.get('building')).toBe(60)
  })
})

// The day lookup is a speed change only: the same segments, in the same order, as checking every
// session against every day (the version before 2026-12-22, kept here as the reference).
function everyDaySegments(days: readonly string[], sessions: ReturnType<typeof s>[], filterProject?: string | null) {
  const out = new Map<string, unknown[]>()
  for (const day of days) out.set(day, [])
  const bounds = days.map(day => { const [y, m, d] = day.split('-').map(Number); return { day, start: new Date(y, m - 1, d).getTime() } })
  for (const x of sessions) {
    if (x.project.startsWith('[') && x.project.endsWith(']')) continue
    if (filterProject && x.project !== filterProject) continue
    const start = Date.parse(x.startedIso)
    const end = Math.max(start, Date.parse(x.endedIso ?? x.startedIso))
    if (!Number.isFinite(start) || !Number.isFinite(end)) continue
    for (const { day, start: dayStart } of bounds) {
      const dayEnd = dayStart + 24 * 60 * 60_000
      const overlaps = start === end ? start >= dayStart && start < dayEnd : start < dayEnd && end > dayStart
      if (!overlaps) continue
      out.get(day)!.push({ startMin: Math.max(0, (start - dayStart) / 60_000), endMin: Math.min(24 * 60, (end - dayStart) / 60_000), project: x.project, topic: x.topic, startIso: x.startedIso, endIso: x.endedIso ?? x.startedIso })
    }
  }
  for (const segments of out.values()) (segments as Array<{ startMin: number }>).sort((a, b) => a.startMin - b.startMin)
  return out
}

describe('timeOfDaySegmentsBlock looks only at the days a session touches', () => {
  it('gives what checking every day gave, across clock changes, unsorted and repeated days', () => {
    let seed = 5
    const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648
    const iso = (ms: number) => new Date(ms).toISOString()
    const days: string[] = []
    for (let i = 0; i < 400; i++) {
      const d = new Date(2026, 0, 1 + i)
      days.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`)
    }
    const shuffled = [...days].sort(() => rnd() - 0.5)
    shuffled.push(days[40], days[200])
    const from = new Date(2025, 11, 25).getTime()
    const sessions = Array.from({ length: 3000 }, (_, i) => {
      const start = from + rnd() * 420 * 86_400_000
      const length = i % 9 === 0 ? 0 : i % 13 === 0 ? rnd() * 3 * 86_400_000 : rnd() * 3 * 3_600_000
      return s(iso(start), iso(start + length), ['F9', 'Moon', '[auto-commit]'][i % 3], `t${i}`)
    })
    for (const list of [days, shuffled]) {
      expect(timeOfDaySegmentsBlock(list, sessions)).toEqual(everyDaySegments(list, sessions))
      expect(timeOfDaySegmentsBlock(list, sessions, 'Moon')).toEqual(everyDaySegments(list, sessions, 'Moon'))
    }
  })
})
