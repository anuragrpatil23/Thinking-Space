// The AI activity card's figures, from the sittings on screen: counts by source and by whose time,
// the days and the projects. Pure; useAiActivityBlock chooses the sittings and keeps them current.

import { countSittingsBlock } from '@/services/lego_blocks/units/aiActivitySittingCountBlock'
import { type ActivityChain, type ActivitySource, type ParsedSession } from '@/services/lego_blocks/units/aiActivityParserBlock'
import { mergedDurationMsBlock } from '@/services/lego_blocks/units/aiActivityStatsBlock'
import { isoDayLocalBlock } from '@/services/lego_blocks/units/localDateBlock'
import { wakingDayBlock } from '@/services/lego_blocks/units/wakingDayBlock'
import { mergedSpansMsBlock, workedSpansBlock, type WorkedSpanBlock } from '@/services/lego_blocks/units/workedSpansBlock'

export interface ActivityDay {
  date: string
  totalMsgs: number
  totalChains: number
  /** Per-project msg counts on this day. */
  byProject: Record<string, number>
  /** Per-project chain message counts on this day, used by chain-based drill views. */
  byChainProject: Record<string, number>
  /** Per-project time worked (ms) on this day, what ran at the same moment once: the rule of the projects'
   *  own totals (workedSpansBlock). Drives the heatmap tint so a day is colored by the project you spent the
   *  most *time* on, not the one with the most messages. */
  byChainProjectDurationMs: Record<string, number>
  /** The sittings that time is of, for whoever puts projects together: two at the same moment are one hour. */
  spansByProject: Record<string, WorkedSpanBlock[]>
}

export interface ActivityProject {
  name: string
  totalMsgs: number
  /** Merged active wall-clock time across the range (overlaps collapsed). */
  totalMs: number
  totalChains: number
  totalSittings: number
  /** Msgs per day across the visible range, in chronological order. */
  sparkline: number[]
  /** Whether this is a noise bucket like [auto-commit] / [telegram]. */
  isNoise: boolean
  /** Whether this is the <unknown> bucket. */
  isUnknown: boolean
}

/** Per-reading-source counts for the sub-source pill labels. */
export interface ReadingCounts {
  all: number
  memorized: number
  readingMd: number
  readingDraw: number
  readingPdf: number
  readingEpub: number
  workingApp: number
}

interface DayRange { startIso: string; endIso: string }

/** Whether a moment lies in the days of a range; a day ends at the next waking up. */
export function inDaysBlock({ startIso, endIso }: DayRange): (at: string) => boolean {
  return (at) => { const day = wakingDayBlock(at); return day >= startIso && day <= endIso }
}

function isoDaysBetween(startIso: string, endIso: string): string[] {
  const out: string[] = []
  const cur = new Date(startIso + 'T00:00:00')
  const end = new Date(endIso + 'T00:00:00')
  while (cur <= end) {
    out.push(isoDayLocalBlock(cur))
    cur.setDate(cur.getDate() + 1)
  }
  return out
}

function isNoiseProject(name: string): boolean {
  return name.startsWith('[') && name.endsWith(']')
}

/** The sittings of the person and of agents in the range, and each approval the person gave in any of them. */
export function countActorsBlock(sessions: ParsedSession[], range: DayRange): { actorCounts: { me: number; agents: number }; touchIsos: string[] } {
  const inRange = inDaysBlock(range)
  let me = 0
  let agents = 0
  const touches: string[] = []
  for (const s of sessions) {
    if (inRange(s.startedIso)) {
      if (s.actor === 'agent') agents += countSittingsBlock([s])
      else me += countSittingsBlock([s])
    }
    for (const t of s.touchIsos ?? []) {
      if (inRange(t)) touches.push(t)
    }
  }
  touches.sort()
  return { actorCounts: { me, agents }, touchIsos: touches }
}

export function countSourcesBlock(sessions: ParsedSession[], range: DayRange): {
  sourceCounts: { claudeCode: number; codex: number; chatgpt: number; grok: number; reading: number }
  readingCounts: ReadingCounts
} {
  const inRange = inDaysBlock(range)
  let claudeCode = 0
  let codex = 0
  let chatgpt = 0
  let grok = 0
  let memorized = 0
  let readingMd = 0
  let readingDraw = 0
  let readingPdf = 0
  let readingEpub = 0
  let workingApp = 0
  for (const s of sessions) {
    if (!inRange(s.startedIso) || countSittingsBlock([s]) === 0) continue
    const src: ActivitySource = s.source
    if (src === 'codex') codex += 1
    else if (src === 'chatgpt') chatgpt += 1
    else if (src === 'grok') grok += 1
    else if (src === 'memorized') memorized += 1
    else if (src === 'reading-md') readingMd += 1
    else if (src === 'reading-draw') readingDraw += 1
    else if (src === 'reading-pdf') readingPdf += 1
    else if (src === 'reading-epub') readingEpub += 1
    else if (src === 'working-app') workingApp += 1
    else if (src === 'claude-code') claudeCode += 1
  }
  const reading = memorized + readingMd + readingDraw + readingPdf + readingEpub + workingApp
  return {
    sourceCounts: { claudeCode, codex, chatgpt, grok, reading },
    readingCounts: { all: reading, memorized, readingMd, readingDraw, readingPdf, readingEpub, workingApp },
  }
}

export function activityDaysBlock({ sessions, chains, startIso, endIso }: DayRange & { sessions: ParsedSession[]; chains: ActivityChain[] }): ActivityDay[] {
  const dayList = isoDaysBetween(startIso, endIso)
  const map = new Map<string, ActivityDay>()
  for (const date of dayList) {
    map.set(date, {
      date,
      totalMsgs: 0,
      totalChains: 0,
      byProject: {},
      byChainProject: {},
      byChainProjectDurationMs: {},
      spansByProject: {},
    })
  }
  // Every count by day asks `wakingDayBlock`, here and in the opened day, so a cell and what it opens agree.
  for (const s of sessions) {
    const date = wakingDayBlock(s.startedIso)
    const day = map.get(date)
    if (!day) continue
    day.totalMsgs += s.userMsgCount
    day.byProject[s.project] = (day.byProject[s.project] ?? 0) + s.userMsgCount
  }
  // Chain counts per day (a chain belongs to its start day).
  for (const c of chains) {
    const date = wakingDayBlock(c.startedIso)
    const day = map.get(date)
    if (day) {
      day.totalChains += 1
      day.byChainProject[c.project] =
        (day.byChainProject[c.project] ?? 0) + c.msgCount
      const spans = workedSpansBlock([c])
      if (spans.length > 0) (day.spansByProject[c.project] ??= []).push(...spans)
    }
  }
  for (const day of map.values()) {
    for (const [project, spans] of Object.entries(day.spansByProject)) day.byChainProjectDurationMs[project] = mergedSpansMsBlock(spans)
  }
  return dayList.map(d => map.get(d)!)
}

/** Every project of the range, the one with the most time first. */
export function activityProjectsBlock({ sessions, chains, startIso, endIso }: DayRange & { sessions: ParsedSession[]; chains: ActivityChain[] }): ActivityProject[] {
  const dayList = isoDaysBetween(startIso, endIso)
  const dayIndex = new Map(dayList.map((d, i) => [d, i]))
  const accum = new Map<string, ActivityProject>()

  const ensureProject = (key: string): ActivityProject => {
    const existing = accum.get(key)
    if (existing) return existing
    const next: ActivityProject = {
      name: key,
      totalMsgs: 0,
      totalMs: 0,
      totalChains: 0,
      totalSittings: 0,
      sparkline: new Array(dayList.length).fill(0),
      isNoise: isNoiseProject(key),
      isUnknown: key === '<unknown>',
    }
    accum.set(key, next)
    return next
  }

  // The count of sittings is by sitting, but visible project ranking/counts
  // are chain-based so chips, heatmap tint, and drilldown table agree.
  for (const s of sessions) {
    const p = ensureProject(s.project)
    p.totalSittings += countSittingsBlock([s])
  }
  const chainsByProject = new Map<string, ActivityChain[]>()
  for (const c of chains) {
    const p = ensureProject(c.project)
    p.totalMsgs += c.msgCount
    p.totalChains += 1
    const idx = dayIndex.get(wakingDayBlock(c.startedIso))
    if (idx != null) p.sparkline[idx] += c.msgCount
    const list = chainsByProject.get(c.project)
    if (list) list.push(c)
    else chainsByProject.set(c.project, [c])
  }
  // Merged active time per project (overlaps collapsed) — the same semantics
  // the drill totals use, so the chip time and the drill totals agree.
  for (const [project, projectChains] of chainsByProject) {
    ensureProject(project).totalMs = mergedDurationMsBlock(projectChains)
  }
  // Rank by time spent — that's the number the chips now surface.
  return [...accum.values()].sort((a, b) => b.totalMs - a.totalMs)
}
