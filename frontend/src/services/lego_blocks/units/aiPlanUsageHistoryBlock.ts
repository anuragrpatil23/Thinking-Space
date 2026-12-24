/**
 * The weekly plan limit over time: how many points of it each day used, and
 * which project used them.
 *
 * Built on the limit ledger (`aiLimitShareBlock`), so every bar is a measured
 * movement of the provider's own meter — not tokens converted at a guessed
 * rate. This block only does the last step: put each movement on a calendar
 * day and under a project.
 *
 * Pure apart from the local timezone, which decides what "a day" is the same
 * way the trend chart and heatmap decide it.
 */

import {
  visibleProvidersBlock,
  type AiLimitsProviderBlock,
  type AiLimitsProviderIdBlock,
} from '@/services/lego_blocks/units/aiLimitsModelBlock'
import { wakingDayBlock } from '@/services/lego_blocks/units/wakingDayBlock'

/** One movement of a provider's weekly meter. */
export interface PlanUsageMoveBlock {
  /** Epoch seconds of the reading that revealed the movement. */
  t: number
  provider: AiLimitsProviderIdBlock
  /** Base session id that spent it, or null when no local session did. */
  baseSid: string | null
  /** Percentage points of the weekly limit. */
  pct: number
  /** When the week it was spent in resets, epoch seconds, or null if unknown. */
  weekEndsAt?: number | null
}

/** Whether two lists hold the same moves in the same order. */
export function samePlanUsageMovesBlock(a: readonly PlanUsageMoveBlock[], b: readonly PlanUsageMoveBlock[]): boolean {
  if (a === b) return true
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) {
    const x = a[i]
    const y = b[i]
    if (x.t !== y.t || x.provider !== y.provider || x.baseSid !== y.baseSid || x.pct !== y.pct || (x.weekEndsAt ?? null) !== (y.weekEndsAt ?? null)) return false
  }
  return true
}

export interface PlanUsageDayBlock {
  /** Local calendar day, YYYY-MM-DD. */
  date: string
  /** Points of the weekly limit, by project — the person's and the agents'
   *  together, because they draw on one shared limit. */
  byProject: Record<string, number>
  /** The agents' part of each `byProject` figure (a subset, never extra). */
  agentByProject: Record<string, number>
  /**
   * Points no known session accounts for: usage on claude.ai, on a machine
   * whose sessions never reached this vault, or a session with no project.
   * Kept as its own figure rather than spread over the projects that were
   * running — absence is not evidence (DERIVATION.md).
   */
  unattributed: number
}

/**
 * One row per requested date, in the order given, for one provider.
 *
 * A row is all zeros both for a day nothing was used and for a day from before
 * the capture existed; `hasPlanUsageHistoryBlock` is how a caller tells an
 * empty chart from "nothing measured here".
 */
export function buildPlanUsageDaysBlock(
  moves: readonly PlanUsageMoveBlock[],
  projectByBaseSid: ReadonlyMap<string, string>,
  dates: readonly string[],
  provider: AiLimitsProviderIdBlock,
  /** Whose spend a move was: the window of its session running at that
   *  moment. Absent → everything reads as the person's, as before. */
  actorOfMove?: (move: PlanUsageMoveBlock) => 'me' | 'agent',
): PlanUsageDayBlock[] {
  const rows = new Map<string, PlanUsageDayBlock>()
  for (const date of dates) rows.set(date, { date, byProject: {}, agentByProject: {}, unattributed: 0 })

  for (const move of moves) {
    if (move.provider !== provider || !(move.pct > 0)) continue
    const row = rows.get(wakingDayBlock(move.t * 1000))
    if (!row) continue
    const project = move.baseSid ? projectByBaseSid.get(move.baseSid) : undefined
    if (project) {
      row.byProject[project] = (row.byProject[project] ?? 0) + move.pct
      if (actorOfMove?.(move) === 'agent') {
        row.agentByProject[project] = (row.agentByProject[project] ?? 0) + move.pct
      }
    } else row.unattributed += move.pct
  }
  return dates.map((date) => rows.get(date) as PlanUsageDayBlock)
}

/** Which providers have any weekly movement on record at all. */
export function providersWithPlanUsageHistoryBlock(
  moves: readonly PlanUsageMoveBlock[],
): AiLimitsProviderIdBlock[] {
  const seen = new Set<AiLimitsProviderIdBlock>()
  for (const move of moves) if (move.pct > 0) seen.add(move.provider)
  return (['claude', 'codex'] as const).filter((id) => seen.has(id))
}

/**
 * Which providers the plan-usage section has anything to say about: a live
 * meter, a recorded history, or both. Empty means the section does not render.
 */
export function planUsageProviderIdsBlock(
  providers: AiLimitsProviderBlock[],
  moves: readonly PlanUsageMoveBlock[],
): AiLimitsProviderIdBlock[] {
  const ids = new Set<AiLimitsProviderIdBlock>(providersWithPlanUsageHistoryBlock(moves))
  for (const provider of visibleProvidersBlock(providers)) ids.add(provider.id)
  return (['claude', 'codex'] as const).filter((id) => ids.has(id))
}

/** Points for a chart axis or tooltip: "<1%" for a sliver, whole points otherwise. */
export function formatPlanUsagePctBlock(pct: number): string {
  if (!(pct > 0)) return '0%'
  if (pct < 0.5) return '<1%'
  return `${Math.round(pct)}%`
}

/** About how wide a character of a week's label is, at the chart's 10 px. */
const WEEK_LABEL_CHAR_PX = 6

/**
 * What to print over each week's band, so that no label runs into the next one's or into the axis:
 * the words when every band has room for them, else the figure alone, and nothing over a band too
 * narrow for that. One wording for the whole chart. `pct` is null for a week with nothing to say.
 */
export function planUsageWeekLabelsBlock(bands: ReadonlyArray<{ pct: number | null; widthPx: number }>): Array<string | null> {
  const fits = (label: string, widthPx: number) => label.length * WEEK_LABEL_CHAR_PX <= widthPx
  const words = (pct: number) => `${formatPlanUsagePctBlock(pct)} this week`
  const roomForWords = bands.every(({ pct, widthPx }) => pct === null || fits(words(pct), widthPx))
  return bands.map(({ pct, widthPx }) => {
    if (pct === null) return null
    const label = roomForWords ? words(pct) : formatPlanUsagePctBlock(pct)
    return fits(label, widthPx) ? label : null
  })
}

/** One weekly window of a provider, and how much of its limit was used in it. */
export interface PlanUsageWeekBlock {
  /** Epoch seconds the window opened (its reset, less seven days). */
  startsAt: number
  /** Epoch seconds the window resets. */
  endsAt: number
  /**
   * Points of the limit used in the window, every movement added up. Past 100
   * when the provider wiped the meter early and it filled again, which the
   * meter itself never shows: it only ever holds the current fill.
   */
  pct: number
  /**
   * False for the earliest window on record: the capture may have begun part
   * way through it, so its total can miss what came before. Every later window
   * was captured from its start.
   */
  complete: boolean
}

const WEEK_SECONDS_BLOCK = 7 * 24 * 60 * 60

/** A provider's weekly windows with any movement, oldest first. */
export function buildPlanUsageWeeksBlock(
  moves: readonly PlanUsageMoveBlock[],
  provider: AiLimitsProviderIdBlock,
): PlanUsageWeekBlock[] {
  const byEnd = new Map<number, number>()
  for (const move of moves) {
    if (move.provider !== provider || !(move.pct > 0)) continue
    if (move.weekEndsAt == null) continue
    byEnd.set(move.weekEndsAt, (byEnd.get(move.weekEndsAt) ?? 0) + move.pct)
  }
  return [...byEnd.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([endsAt, pct], at) => ({ startsAt: endsAt - WEEK_SECONDS_BLOCK, endsAt, pct, complete: at > 0 }))
}

/**
 * The window a live meter is in, matched by its reset time. The provider
 * rounds reset times, so an hour either way is the same window.
 */
export function planUsageWeekEndingBlock(
  weeks: readonly PlanUsageWeekBlock[],
  resetsAt: number | null | undefined,
): PlanUsageWeekBlock | null {
  if (resetsAt == null) return null
  return weeks.find((week) => Math.abs(week.endsAt - resetsAt) <= 3600) ?? null
}

/**
 * The line under a weekly meter, or null. The meter holds only the current
 * fill, so after an early wipe the week's real use is more than it shows,
 * often past 100%. Five points of slack so rounding between the two figures
 * never prints a note.
 */
export function weekUsedNoteBlock(weekUsedPct: number | null | undefined, meterPct: number | null | undefined): string | null {
  if (weekUsedPct == null || meterPct == null || weekUsedPct < meterPct + 5) return null
  return `${Math.round(weekUsedPct)}% used this week, counting an early reset`
}
