import { buildLimitLedgerBlock, parseClaudeUsageLogBlock } from './aiLimitShareBlock'

// How much of the week's usage some sessions have taken since a moment, out of
// Claude Code's own readings. The same measuring as the day table's "% of the
// week" (aiLimitShareBlock.ts), over the days that matter here, so that the
// command line can answer without parsing any transcript.

const DAY_S = 24 * 60 * 60
/** What a session costs in points is learnt from the days before as well. */
const LEARN_FROM_S = 7 * DAY_S

export interface WeekShareUsedBlock {
  /** Points of the week. */
  percent: number
  /** False when no reading was taken since: 0 then only means not known. */
  isMeasured: boolean
  /** When that week ends, ISO; null when no reading says. */
  endsAt: string | null
  /** That week has ended, so what was given for it has too. */
  isOver: boolean
}

export function weekShareUsedBlock(logText: string, { since, sessionIds, now = Date.now() }: { since: string; sessionIds: readonly string[]; now?: number }): WeekShareUsedBlock {
  const from = Date.parse(since) / 1000
  const samples = parseClaudeUsageLogBlock(logText).filter(sample => sample.t >= from - LEARN_FROM_S)
  const readings = samples.filter(sample => sample.weekly !== null && sample.weeklyResetsAt !== null)
  // The week it was given in, by the reading nearest to that moment. An idle session can repeat last week's end, which is before it.
  const nearest = readings.filter(sample => sample.weeklyResetsAt! > from)
    .reduce<(typeof readings)[number] | null>((best, sample) => (best && Math.abs(best.t - from) <= Math.abs(sample.t - from) ? best : sample), null)
  const ends = nearest?.weeklyResetsAt ?? from + 7 * DAY_S
  const ids = new Set(sessionIds.map(id => id.toLowerCase()))
  const percent = buildLimitLedgerBlock(samples).entries
    .filter(entry => entry.kind === 'weekly' && entry.sid !== null && ids.has(entry.sid) && entry.t >= from && entry.t <= ends)
    .reduce((sum, entry) => sum + entry.pct, 0)
  return { percent, isMeasured: readings.some(sample => sample.t >= from), endsAt: nearest ? new Date(ends * 1000).toISOString() : null, isOver: now / 1000 >= ends }
}
