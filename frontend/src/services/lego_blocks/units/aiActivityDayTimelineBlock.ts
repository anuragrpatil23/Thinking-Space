// The day timeline's geometry: which sittings make one pill, which hours the strip covers, and
// where each pill lies. Pure; AiActivityDayTimelineBlock draws it.

import type { ActivityChain } from '@/services/lego_blocks/units/aiActivityParserBlock'
import { clockHoursSinceBlock } from '@/services/lego_blocks/units/localDateBlock'

const MIN_PILL_PX = 8
/** What a session with no length of its own is drawn as. */
const PILL_DEFAULT_DURATION_MIN = 15
// Slack: chains within this many pixels (~15 min) can share a row even if
// their bounding boxes technically overlap. Stops a flurry of short sessions
// from exploding the strip vertically. Never so far that one lies over all of
// another: `MIN_PILL_PX` of the one before stay in sight, or it takes a new row.
const ROW_PACK_SLACK_PX = 14
/** Hours after the day's midnight: someone who woke at night and slept a day and a half later. */
const LAST_HOUR = 60

/** Sittings drawn as one: the same project's, at the same time. */
export interface DayPillBlock {
  key: string
  project: string
  startedIso: string
  endedIso: string
  chains: ActivityChain[]
  msgCount: number
  topic: string
  /** Agents' work: drawn hatched, never merged with the person's pills. */
  agent: boolean
  /** Agent waits from the pill's sessions — drawn as a dotted tail, never as
   *  a filled bar, because waiting is not working. */
  waits: Array<{ startMs: number; endMs: number; label: string }>
}

export interface PlacedDayPillBlock {
  key: string
  pill: DayPillBlock
  leftPx: number
  widthPx: number
  row: number
}

// Collapse overlapping same-project chains into a single visual pill so two
// parallel sessions (different terminals, same cwd) read as one block of
// work on the strip. The drill table below still surfaces each underlying
// chain on its own row — the timeline is the only place we merge.
export function dayPillsBlock(chains: ActivityChain[]): DayPillBlock[] {
  if (chains.length === 0) return []
  // Merge key includes the actor: a person's pill and an agent's pill for the
  // same project overlap all the time and must stay two pills.
  const byProject = new Map<string, ActivityChain[]>()
  for (const c of chains) {
    const k = c.actor === 'agent' ? `${c.project}\u0000agent` : c.project
    const arr = byProject.get(k) ?? []
    arr.push(c)
    byProject.set(k, arr)
  }
  const out: DayPillBlock[] = []
  for (const [groupKey, list] of byProject) {
    const project = list[0].project
    const agent = list[0].actor === 'agent'
    const sorted = [...list].sort(
      (a, b) => Date.parse(a.startedIso) - Date.parse(b.startedIso),
    )
    let cur: { startMs: number; endMs: number; chains: ActivityChain[] } | null = null
    const flush = () => {
      if (!cur) return
      const first = cur.chains[0]
      const msgCount = cur.chains.reduce((n, c) => n + c.msgCount, 0)
      const waits = cur.chains.flatMap(c =>
        c.sessions.flatMap(s =>
          (s.waits ?? []).map(w => ({ startMs: Date.parse(w.startIso), endMs: Date.parse(w.endIso), label: w.label })),
        ),
      )
      out.push({
        key: `${groupKey}::${cur.startMs}::${cur.chains.length}`,
        project,
        agent,
        waits,
        startedIso: new Date(cur.startMs).toISOString(),
        endedIso: new Date(cur.endMs).toISOString(),
        chains: cur.chains,
        msgCount,
        topic:
          cur.chains.length === 1
            ? first.topic
            : `${cur.chains.length} parallel sessions · ${first.topic}`,
      })
    }
    for (const c of sorted) {
      const s = Date.parse(c.startedIso)
      const e = Date.parse(c.endedIso)
      if (cur && s < cur.endMs) {
        cur.chains.push(c)
        if (e > cur.endMs) cur.endMs = e
      } else {
        flush()
        cur = { startMs: s, endMs: e, chains: [c] }
      }
    }
    flush()
  }
  return out
}

// Compute axis: start at hour 0; end at the later of 24 and the latest
// pill-end hour (rounded up), capped to avoid runaway widths.
// `nowHour` is null when now is not on this strip.
export function dayStripHoursBlock({ pills, dayStartMs, fitActive, nowHour }: {
  pills: DayPillBlock[]
  dayStartMs: number
  fitActive: boolean
  nowHour: number | null
}): { startHour: number; endHour: number } {
  if (pills.length === 0) return { startHour: 0, endHour: 24 }
  let latestHourFractional = 24
  for (const p of pills) {
    const startedH = clockHoursSinceBlock(Date.parse(p.startedIso), dayStartMs)
    const endedH = clockHoursSinceBlock(Date.parse(p.endedIso), dayStartMs)
    const lastTouched = Math.max(startedH, endedH) + PILL_DEFAULT_DURATION_MIN / 60
    if (lastTouched > latestHourFractional) latestHourFractional = lastTouched
  }
  // Reaches "now" too, so the marker always has a place on the strip.
  const end = Math.min(LAST_HOUR, Math.ceil(Math.max(latestHourFractional, nowHour === null ? 0 : nowHour + 0.25)))
  let first = 24
  let last = 0
  for (const p of pills) {
    const startedH = clockHoursSinceBlock(Date.parse(p.startedIso), dayStartMs)
    const endedH = clockHoursSinceBlock(Date.parse(p.endedIso), dayStartMs)
    first = Math.min(first, startedH)
    last = Math.max(last, startedH + PILL_DEFAULT_DURATION_MIN / 60, endedH)
  }
  // A day that began late and ran far past midnight starts where it began.
  if (!fitActive) return { startHour: end > 30 ? Math.max(0, Math.floor(first) - 1) : 0, endHour: end }
  return {
    startHour: Math.max(0, Math.floor(first) - 1),
    endHour: Math.min(end, Math.ceil(last) + 1),
  }
}

// Lay pills out in rows; pack greedily so overlapping pills (different
// projects, since same-project overlaps are already merged into one pill)
// stack vertically.
export function placeDayPillsBlock({ pills, dayStartMs, startHour, endHour, pxPerHour }: {
  pills: DayPillBlock[]
  dayStartMs: number
  startHour: number
  endHour: number
  pxPerHour: number
}): { placed: PlacedDayPillBlock[]; rows: number } {
  const sorted = [...pills].sort(
    (a, b) => Date.parse(a.startedIso) - Date.parse(b.startedIso),
  )
  const rowEnds: number[] = []
  /** Where the last pill of each row begins. */
  const rowLefts: number[] = []
  const out: PlacedDayPillBlock[] = []
  for (const c of sorted) {
    const rawStartedH = clockHoursSinceBlock(Date.parse(c.startedIso), dayStartMs)
    let rawEndedH = clockHoursSinceBlock(Date.parse(c.endedIso), dayStartMs)
    if (rawEndedH < rawStartedH + PILL_DEFAULT_DURATION_MIN / 60) {
      rawEndedH = rawStartedH + PILL_DEFAULT_DURATION_MIN / 60
    }
    // Clamp the visible portion to the strip window. A session that started
    // before the selected day (long-running multi-day session) gets its left
    // edge pinned to the day's 0h; one that runs past the strip's end gets
    // its right edge pinned to endHour. Tooltip still shows the real times.
    const startedH = Math.max(rawStartedH, startHour)
    const endedH = Math.min(rawEndedH, endHour)
    if (endedH <= startedH) continue // entirely outside the visible window
    const leftPx = (startedH - startHour) * pxPerHour
    const widthPx = Math.max(MIN_PILL_PX, (endedH - startedH) * pxPerHour)
    // A wait's dotted tail shares the pill's row, so the row is reserved to
    // the end of the latest wait — otherwise a later pill packs on top of it.
    const waitEndH = c.waits.reduce(
      (m, w) => Math.max(m, Math.min(clockHoursSinceBlock(w.endMs, dayStartMs), endHour)),
      0,
    )
    const extentPx = Math.max(leftPx + widthPx, (waitEndH - startHour) * pxPerHour)
    let row = rowEnds.findIndex((end, at) => end <= leftPx || (end <= leftPx + ROW_PACK_SLACK_PX && rowLefts[at] + MIN_PILL_PX <= leftPx))
    if (row === -1) {
      row = rowEnds.length
      rowEnds.push(0)
    }
    rowEnds[row] = extentPx
    rowLefts[row] = leftPx
    out.push({ key: c.key, pill: c, leftPx, widthPx, row })
  }
  return { placed: out, rows: rowEnds.length }
}
