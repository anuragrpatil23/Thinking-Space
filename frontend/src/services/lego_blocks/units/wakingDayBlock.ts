// Which day a moment belongs to: a day runs from waking up to the next waking up.
//
// "If the session was started on the night before, it is still the previous day.
// A new day starts when I wake up." The one rule for every count by day
// (docs/contracts/DERIVATION.md); no surface cuts days of its own.
//
// Waking up is read from the person's own messages, never an agent's or a
// timer's: it is the end of a long break between two of them. Not every long
// break is a night (an afternoon away was longer than the night before it), and
// the hour says nothing once someone has travelled, because a transcript does not
// say its time zone. So the night is the long break that ends nearest to a day
// after the last waking. Checked against 29 days with a move of 11.5 hours in them.

import type { ParsedSession } from '@/services/lego_blocks/units/aiActivityParserBlock'
import { isoDayLocalBlock } from '@/services/lego_blocks/units/localDateBlock'

const HOUR = 3_600_000
/** The shortest night. The shortest in those 29 days was 5.2 hours. */
export const NIGHT_BREAK_MS = 5 * HOUR
/** No night ends sooner than this after waking, and past the other end there is nothing to choose between. */
const SHORTEST_DAY_MS = 12 * HOUR
const LONGEST_DAY_MS = 36 * HOUR
/** Where a day starts when no message says: early morning, on this device's clock. */
const DEFAULT_WAKING_HOUR = 6

/** The moments (ms) someone woke up, from the spans in which they were writing. */
export function wakingTimesBlock(spans: ReadonlyArray<readonly [number, number]>): number[] {
  const sorted = [...spans].sort((a, b) => a[0] - b[0])
  if (sorted.length === 0) return []
  const breakEnds: number[] = []
  let until = sorted[0][1]
  for (const [start, end] of sorted) {
    if (start - until >= NIGHT_BREAK_MS) breakEnds.push(start)
    until = Math.max(until, end)
  }
  const wakings = [sorted[0][0]]
  for (let i = 0; i < breakEnds.length; ) {
    const woke = wakings[wakings.length - 1]
    const off = (at: number) => Math.abs(at - woke - 24 * HOUR)
    if (breakEnds[i] - woke < SHORTEST_DAY_MS) { i += 1; continue }
    let best = i
    for (let j = i + 1; j < breakEnds.length && breakEnds[j] - woke <= LONGEST_DAY_MS; j += 1) {
      if (off(breakEnds[j]) < off(breakEnds[best])) best = j
    }
    wakings.push(breakEnds[best])
    i = best + 1
  }
  return wakings
}

/** Moments of writing (ms, in order) as `[from, to]` seconds, broken where an hour passed without any. */
export function writingRunsBlock(times: readonly number[]): Array<[number, number]> {
  const runs: Array<[number, number]> = []
  for (const ms of times) {
    const t = Math.floor(ms / 1000)
    const last = runs[runs.length - 1]
    if (last && t - last[1] < 3600) last[1] = t
    else runs.push([t, t])
  }
  return runs
}

/** When the person was writing, as far as the sessions say. A row that only knows
 *  when it was saved, and reading or logging by hand, say nothing. */
export function writingSpansBlock(sessions: readonly ParsedSession[]): Array<[number, number]> {
  return sessions.flatMap((s): Array<[number, number]> => {
    if (s.path.startsWith('native/')) return (s.said ?? []).map(([from, to]) => [from * 1000, to * 1000])
    if (!s.path.startsWith('history/') && s.source !== 'chatgpt' && s.source !== 'grok') return []
    const start = Date.parse(s.startedIso)
    return Number.isFinite(start) ? [[start, Math.max(start, Date.parse(s.endedIso ?? s.startedIso) || start)]] : []
  })
}

let wakings: readonly number[] = []

/** Set by the activity load, before anyone is handed its sessions. */
export function setWakingTimesBlock(next: readonly number[]): void {
  wakings = next
}

/** The last waking at or before a moment; null where none is near enough to say. */
export function wokeBeforeBlock(at: number): number | null {
  let lo = 0
  let hi = wakings.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (wakings[mid] <= at) lo = mid + 1
    else hi = mid
  }
  const woke = lo > 0 ? wakings[lo - 1] : null
  return woke !== null && at - woke <= LONGEST_DAY_MS ? woke : null
}

/** The day a moment belongs to, `YYYY-MM-DD`: the date its waking up was on. */
export function wakingDayBlock(value: Date | string | number): string {
  const at = new Date(value).getTime()
  return isoDayLocalBlock(wokeBeforeBlock(at) ?? at - DEFAULT_WAKING_HOUR * HOUR)
}
