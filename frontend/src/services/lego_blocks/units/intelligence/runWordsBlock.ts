// What the runs list says about a run, waiting, running or finished, and how finished runs are put together.

import { appLocaleBlock } from '@/services/lego_blocks/units/regionFormatBlock'
import { formatSecondsBlock } from '@/services/lego_blocks/units/intelligence/engineStatusBlock'
import type { TelemetryEntry } from '@/services/lego_blocks/units/intelligence/intelligenceTelemetryBlock'

export function fmtMs(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)}ms`
  if (ms < 10_000) return `${(ms / 1000).toFixed(1)}s`
  return formatSecondsBlock(ms / 1000)
}

/** End-to-end output tokens per second ("e2e/s"): output over the whole run's
 *  wall time, which includes reading the prompt and sharing the engine with
 *  other jobs — so it reads well under the engine's own decode speed, which the
 *  engine's facts show when it reports it. A job-latency figure, not a
 *  measure of the model. */
export function tokensPerSecondBlock(entry: TelemetryEntry): number | null {
  const out = entry.usage?.completionTokens ?? 0
  if (entry.status !== 'ok' || out <= 0 || entry.latencyMs <= 0) return null
  return out / (entry.latencyMs / 1000)
}

export function fmtAgo(since: number, now: number): string {
  return fmtMs(Math.max(0, now - since))
}

/** Short day label for a job's subject date, e.g. "Aug 16". Bare when the value
 *  is not a parseable date — some contract inputs carry a range label rather
 *  than a timestamp, and showing it as-is beats showing nothing. */
export function fmtSubjectDate(dateIso?: string): string | null {
  if (!dateIso) return null
  const d = new Date(dateIso)
  if (Number.isNaN(d.getTime())) return dateIso
  return d.toLocaleDateString(appLocaleBlock(), { month: 'short', day: 'numeric' })
}

/** Subject first: "Thinking-Space · Oct 30" or "Reuters · Fed holds rates" is
 *  what you are waiting for. An item's headline beats its date; jobs with no
 *  subject at all fall back to their type. */
export function subjectBlock(run: { taskId: string; project?: string; dateIso?: string; title?: string }): string {
  const parts = run.title ? [run.project, run.title] : [run.project, fmtSubjectDate(run.dateIso)]
  return parts.filter(Boolean).join(' · ') || taskLabelBlock(run.taskId)
}

/** "range-summary-label" → "range label", "session-digest" → "session digest". */
export function taskLabelBlock(taskId: string): string {
  return taskId.replace(/^range-summary-(?=.)/, 'range ').replace(/-/g, ' ')
}

export function fmtTokens(n: number): string {
  return n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n)
}

export function fmtTps(tps: number): string {
  return tps < 10 ? tps.toFixed(1) : String(Math.round(tps))
}

export function fmtClock(ts: number): string {
  return new Date(ts).toLocaleTimeString(appLocaleBlock(), { hour: 'numeric', minute: '2-digit' })
}

/** Finished runs as displayed: errors pinned first (they are why you opened
 *  this), then everything in order, with runs of consecutive cache hits for the
 *  same task folded into one line — fourteen identical "cache-hit chain-stitch"
 *  rows say one thing fourteen times. */
export type FinishedRowBlock =
  | { kind: 'run'; entry: TelemetryEntry }
  | { kind: 'cache'; taskId: string; entries: TelemetryEntry[] }

export function groupFinishedBlock(entries: TelemetryEntry[]): FinishedRowBlock[] {
  const rows: FinishedRowBlock[] = entries.filter(e => e.status === 'error').map(entry => ({ kind: 'run', entry }))
  for (const entry of entries) {
    if (entry.status === 'error') continue
    const last = rows[rows.length - 1]
    if (entry.status === 'cache-hit') {
      if (last?.kind === 'cache' && last.taskId === entry.taskId) last.entries.push(entry)
      else rows.push({ kind: 'cache', taskId: entry.taskId, entries: [entry] })
    } else {
      rows.push({ kind: 'run', entry })
    }
  }
  return rows
}

/** Where a run came from — the part of the app that asked for it. Read off the
 *  contract id, which already names its family; anything new lands in Other
 *  until it is listed here. */
export interface RunOriginBlock { id: string; label: string }
const RUN_ORIGINS: Array<RunOriginBlock & { match: (taskId: string) => boolean }> = [
  {
    id: 'ai-activity',
    label: 'AI activity',
    match: t => t === 'session-digest' || t === 'chain-stitch' || t.startsWith('range-summary'),
  },
  {
    id: 'feed',
    label: 'Feed',
    match: t => t.startsWith('article-') || t.startsWith('feed-') || t === 'story-card',
  },
  { id: 'reading', label: 'Reading', match: t => t.startsWith('reading-') },
  { id: 'settings', label: 'Settings', match: t => t.startsWith('settings-') },
]
const OTHER_ORIGIN: RunOriginBlock = { id: 'other', label: 'Other' }

function originOfBlock(taskId: string): RunOriginBlock {
  return RUN_ORIGINS.find(o => o.match(taskId)) ?? OTHER_ORIGIN
}

/** Finished runs split by source, most recently active source first, each with
 *  a one-line summary: typical speed and time for its real (non-cache) runs. */
export function groupByOriginBlock(entries: TelemetryEntry[]): Array<{
  origin: RunOriginBlock
  entries: TelemetryEntry[]
  failed: number
  summary: string | null
}> {
  const groups = new Map<string, { origin: RunOriginBlock; entries: TelemetryEntry[] }>()
  for (const entry of entries) {
    const origin = originOfBlock(entry.taskId)
    const group = groups.get(origin.id) ?? { origin, entries: [] }
    group.entries.push(entry)
    groups.set(origin.id, group)
  }
  return [...groups.values()].map(group => {
    const real = group.entries.filter(e => e.status === 'ok')
    const tps = real.map(tokensPerSecondBlock).filter((n): n is number => n != null)
    const took = real.map(e => e.latencyMs).filter(ms => ms > 0)
    const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]
    const summary = [
      tps.length ? `${fmtTps(median(tps))} e2e/s` : null,
      took.length ? `~${fmtMs(median(took))} each` : null,
    ].filter(Boolean).join(' · ')
    return {
      ...group,
      failed: group.entries.filter(e => e.status === 'error').length,
      summary: summary || null,
    }
  })
}
