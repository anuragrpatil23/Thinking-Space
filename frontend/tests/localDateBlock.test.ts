import { afterEach, describe, expect, it } from 'vitest'
import {
  clockTimeBlock,
  humanDurationBlock,
  humanDurationMin1Block,
  isoDayLocalBlock,
  mondayOfBlock,
} from '../src/services/lego_blocks/units/localDateBlock'

// The AI-activity files each had their own copy of these. The copies are kept
// here as the reference, so the shared versions stay equal to every one of them.

const oldIsoDay = (value: Date | string | number): string => {
  const d = value instanceof Date ? value : new Date(value)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/** The heatmap's and the rollup's: local midnight. */
const oldMonday = (date: Date): Date => {
  const d = new Date(date)
  const dow = d.getDay()
  const delta = dow === 0 ? -6 : 1 - dow
  d.setDate(d.getDate() + delta)
  d.setHours(0, 0, 0, 0)
  return d
}

/** The range menu's: kept the time of day, and only ever printed the day. */
const oldMondayKeepingTime = (date: Date): Date => {
  const d = new Date(date)
  const dow = d.getDay()
  d.setDate(d.getDate() + (dow === 0 ? -6 : 1 - dow))
  return d
}

const oldDurationMin1 = (ms: number): string => {
  const totalMinutes = Math.max(1, Math.round(ms / 60_000))
  const h = Math.floor(totalMinutes / 60)
  const m = totalMinutes % 60
  if (h === 0) return `${m}m`
  if (m === 0) return `${h}h`
  return `${h}h ${m}m`
}

const HOME_ZONE = process.env.TZ
afterEach(() => {
  if (HOME_ZONE === undefined) delete process.env.TZ
  else process.env.TZ = HOME_ZONE
})

// Behind UTC, ahead of it, a half-hour offset with clock changes, a zone whose clocks change at
// midnight, and both sides of the date line.
const ZONES = ['America/Chicago', 'UTC', 'Australia/Adelaide', 'America/Santiago', 'Pacific/Kiritimati', 'Pacific/Pago_Pago']

/** Every 7 hours for two years: all weekdays, month ends, a leap day, every clock change. */
const instants = (): number[] => {
  const out: number[] = []
  for (let t = Date.UTC(2023, 11, 25); t < Date.UTC(2025, 11, 31); t += 7 * 3_600_000) out.push(t)
  return out
}

describe('local days', () => {
  it.each(ZONES)('match every earlier copy in %s', zone => {
    process.env.TZ = zone
    expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe(zone)
    for (const t of instants()) {
      const iso = new Date(t).toISOString()
      const day = oldIsoDay(t)
      if (isoDayLocalBlock(new Date(t)) !== day || isoDayLocalBlock(iso) !== day || isoDayLocalBlock(t) !== day) {
        throw new Error(`${zone} ${iso}: day differs`)
      }
      const monday = mondayOfBlock(new Date(t))
      if (monday.getTime() !== oldMonday(new Date(t)).getTime()) throw new Error(`${zone} ${iso}: Monday differs`)
      const kept = oldMondayKeepingTime(new Date(t))
      const midnight = new Date(monday)
      if (isoDayLocalBlock(midnight) !== oldIsoDay(kept)) throw new Error(`${zone} ${iso}: range menu's Monday differs`)
      // "Last week", as the range menu works it out.
      for (const d of [kept, midnight]) d.setDate(d.getDate() - 7)
      const keptEnd = new Date(kept)
      const midnightEnd = new Date(midnight)
      for (const d of [keptEnd, midnightEnd]) d.setDate(d.getDate() + 6)
      if (isoDayLocalBlock(midnight) !== oldIsoDay(kept) || isoDayLocalBlock(midnightEnd) !== oldIsoDay(keptEnd)) {
        throw new Error(`${zone} ${iso}: last week differs`)
      }
    }
  })

  it('put an evening on the reader\'s day, across a month end', () => {
    process.env.TZ = 'America/Chicago'
    expect(isoDayLocalBlock('2024-03-01T03:30:00.000Z')).toBe('2024-02-29')
    expect(clockTimeBlock('2024-03-01T03:30:00.000Z')).toBe('9:30pm')
    expect(clockTimeBlock('2024-03-01T06:05:00.000Z')).toBe('12:05am')
    expect(isoDayLocalBlock(mondayOfBlock(new Date('2024-03-03T18:00:00.000Z')))).toBe('2024-02-26')
  })

  it('leave the date they were given alone, and an unreadable one unreadable', () => {
    const d = new Date(2024, 4, 15, 13, 0)
    mondayOfBlock(d)
    isoDayLocalBlock(d)
    expect(d.getTime()).toBe(new Date(2024, 4, 15, 13, 0).getTime())
    expect(isoDayLocalBlock('')).toBe(oldIsoDay(''))
  })
})

describe('durations', () => {
  it('print hours and minutes', () => {
    expect([0, 29_999, 30_000, 45 * 60_000, 60 * 60_000, 135 * 60_000].map(humanDurationBlock))
      .toEqual(['0m', '0m', '1m', '45m', '1h', '2h 15m'])
    expect(humanDurationBlock(-5)).toBe('0m')
  })

  it('never go under a minute in a summary, exactly as its earlier copies', () => {
    for (let ms = -60_000; ms < 4 * 3_600_000; ms += 1_000) {
      if (humanDurationMin1Block(ms) !== oldDurationMin1(ms)) throw new Error(`${ms} ms differs`)
    }
    expect(humanDurationMin1Block(0)).toBe('1m')
  })
})
