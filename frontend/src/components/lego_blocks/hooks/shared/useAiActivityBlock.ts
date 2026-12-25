import { useMemo } from 'react'
import { AI_ACTIVITY_PRESETS, useAiActivityFiltersBlock, type AiActivityPreset, type AiActorView, type AiSourceFilter, type CustomRange, type ReadingSourceFilter } from '@/components/lego_blocks/hooks/shared/useAiActivityFiltersBlock'
import { useAiActivitySessionsBlock } from '@/components/lego_blocks/hooks/shared/useAiActivitySessionsBlock'
import { useTodayIsoBlock } from '@/components/lego_blocks/hooks/shared/useTodayIsoBlock'
import { activityDaysBlock, activityProjectsBlock, countActorsBlock, countSourcesBlock, inDaysBlock, type ActivityDay, type ActivityProject, type ReadingCounts } from '@/services/lego_blocks/units/aiActivityFiguresBlock'
import { resolveCanonicalProjectBlock } from '@/services/lego_blocks/units/aiActivityMappingBlock'
import { buildChains, inheritUnknownSessions, isReadingSource, type ActivityChain, type ParsedSession } from '@/services/lego_blocks/units/aiActivityParserBlock'
import { isoDayLocalBlock } from '@/services/lego_blocks/units/localDateBlock'
import { wakingDayBlock } from '@/services/lego_blocks/units/wakingDayBlock'

export { AI_ACTIVITY_PRESETS, AI_ACTOR_VIEWS } from '@/components/lego_blocks/hooks/shared/useAiActivityFiltersBlock'
export type { AiActivityPreset, AiActorView, AiSourceFilter, CustomRange, ReadingSourceFilter } from '@/components/lego_blocks/hooks/shared/useAiActivityFiltersBlock'
export type { ActivityDay, ActivityProject, ReadingCounts } from '@/services/lego_blocks/units/aiActivityFiguresBlock'

export interface UseAiActivityResult {
  /** Today's local day, kept current while the card stays open. */
  todayIso: string
  /** All chains within the visible range, newest first. */
  chains: ActivityChain[]
  /** Today's chains, newest first — used by the auto-post-it. */
  todayChains: ActivityChain[]
  /** Per-day aggregates for the visible range. */
  days: ActivityDay[]
  /** Per-project aggregates for the visible range. */
  projects: ActivityProject[]
  /** Raw parsed sessions (post-filter), for callers that want their own view. */
  sessions: ParsedSession[]
  /** Every session with its canonical project, ignoring the source and range
   *  filters — for derivations that must not change with what is on screen. */
  allSessions: ParsedSession[]
  loading: boolean
  error: string | null
  preset: AiActivityPreset
  setPreset: (preset: AiActivityPreset) => void
  /** A calendar-relative range (this week / last week / this month) that
   *  overrides the preset and narrows ALL data, not just the heatmap drill.
   *  Null when a preset is the active range. */
  customRange: CustomRange | null
  setCustomRange: (range: CustomRange | null) => void
  /** Which AI tool's sessions to include. Project buckets stay folder-rooted; this
   *  just narrows which sessions feed every downstream aggregation. */
  sourceFilter: AiSourceFilter
  setSourceFilter: (filter: AiSourceFilter) => void
  /** Whose time feeds every aggregation: the person's, the agents', or both. */
  actorView: AiActorView
  setActorView: (view: AiActorView) => void
  /** Sessions in the range per actor, ignoring the actor view — labels the menu. */
  actorCounts: { me: number; agents: number }
  /** Every permission approval (a "touch") in the visible range, from any
   *  session — the person's presence inside agent work, shown even when agent
   *  rows are hidden, never turned into duration. */
  touchIsos: string[]
  /** Sub-source filter within the "Reading" pill (Memorize /
   *  Markdown / Drawing). Only meaningful while sourceFilter === 'reading'. */
  readingSource: ReadingSourceFilter
  setReadingSource: (filter: ReadingSourceFilter) => void
  /** How many sessions exist per source across the visible range — used to label
   *  the source pills and disable empty ones. `reading` is the sum of the whole
   *  reading family. */
  sourceCounts: { claudeCode: number; codex: number; chatgpt: number; grok: number; reading: number }
  /** Per-reading-source counts for the reading sub-source pills. */
  readingCounts: ReadingCounts
  startIso: string
  endIso: string
  refresh: () => void
}

function rangeFromPreset(
  preset: AiActivityPreset,
  earliestSessionIso: string | null,
  todayIso: string,
): { startIso: string; endIso: string } {
  const cfg = AI_ACTIVITY_PRESETS.find(p => p.id === preset) ?? AI_ACTIVITY_PRESETS[2]
  const end = new Date(todayIso + 'T00:00:00')
  const endIso = todayIso
  if (cfg.days == null) {
    return {
      startIso: earliestSessionIso ?? isoDayLocalBlock(new Date(end.getTime() - 365 * 86_400_000)),
      endIso,
    }
  }
  const start = new Date(end)
  start.setDate(end.getDate() - (cfg.days - 1))
  return { startIso: isoDayLocalBlock(start), endIso }
}

export function useAiActivityBlock(
  initialPreset: AiActivityPreset = '7d',
  /** Whose sessions, for a place without the card's menus: what is chosen there does not count here. */
  whole?: AiActorView,
): UseAiActivityResult {
  const todayIso = useTodayIsoBlock()
  const { preset, setPreset, customRange, setCustomRange, sourceFilter, setSourceFilter, actorView, setActorView, readingSource, setReadingSource } = useAiActivityFiltersBlock(initialPreset, todayIso, whole)
  const { allSessions, mappingVersion, loading, error, refresh } = useAiActivitySessionsBlock(todayIso)

  const earliestSessionIso = useMemo<string | null>(() => {
    if (allSessions.length === 0) return null
    let minMs = Infinity
    for (const s of allSessions) {
      const t = Date.parse(s.startedIso)
      if (t < minMs) minMs = t
    }
    if (!Number.isFinite(minMs)) return null
    return wakingDayBlock(minMs)
  }, [allSessions])

  const { startIso, endIso } = useMemo(
    () =>
      customRange
        ? { startIso: customRange.startIso, endIso: customRange.endIso }
        : rangeFromPreset(preset, earliestSessionIso, todayIso),
    [customRange, preset, earliestSessionIso, todayIso],
  )

  // Apply temporal-inheritance once at the all-sessions layer so every
  // downstream view (range-filtered chains, today's chains, per-day, per-project)
  // sees the same enriched project assignments. Anchors from outside the
  // visible range can still rescue an unknown inside it.
  const enrichedSessions = useMemo(
    () => inheritUnknownSessions(allSessions),
    [allSessions],
  )

  // Apply the user's project mapping (rename / merge) on top of the auto-inferred
  // names. Done here — after inheritance, before every aggregation — so chains,
  // chips, heatmap, and the day table all group by the canonical name. Sessions
  // whose name is unchanged keep their identity (no needless object churn).
  const mappedSessions = useMemo(() => {
    void mappingVersion // re-run when the mapping changes
    let changed = false
    const next = enrichedSessions.map(s => {
      const canonical = resolveCanonicalProjectBlock(s.project, s.path, s.cwd)
      if (canonical === s.project) return s
      changed = true
      return { ...s, project: canonical }
    })
    return changed ? next : enrichedSessions
  }, [enrichedSessions, mappingVersion])

  // Apply the AI-source filter before the range overlap step so 'codex'/'claude
  // only' views drive every downstream aggregation (heatmap, area chart,
  // project chips, day timeline, today's chains) consistently.
  const sourceOnlySessions = useMemo(() => {
    if (sourceFilter === 'all') return mappedSessions
    if (sourceFilter === 'reading') {
      // Umbrella: every reading-family source, optionally narrowed to one
      // sub-source by the reading sub-pills.
      return mappedSessions.filter(s => {
        if (!isReadingSource(s.source)) return false
        return readingSource === 'all' || s.source === readingSource
      })
    }
    return mappedSessions.filter(s => s.source === sourceFilter)
  }, [mappedSessions, sourceFilter, readingSource])
  // The actor view narrows the same way, before the range step, so every
  // aggregation follows it. Rows without `actor` are the person's.
  const sourceFilteredSessions = useMemo(() => {
    if (actorView === 'both') return sourceOnlySessions
    const wantAgent = actorView === 'agents'
    return sourceOnlySessions.filter(s => (s.actor === 'agent') === wantAgent)
  }, [sourceOnlySessions, actorView])
  const { actorCounts, touchIsos } = useMemo(() => countActorsBlock(sourceOnlySessions, { startIso, endIso }), [sourceOnlySessions, startIso, endIso])

  // The sittings of the days in range. A session that goes on for days is many sittings.
  const sessions = useMemo(() => {
    const inRange = inDaysBlock({ startIso, endIso })
    return sourceFilteredSessions.filter(s => inRange(s.startedIso))
  }, [sourceFilteredSessions, startIso, endIso])

  // Counts for the pill labels — computed on the range-filtered superset (ignoring
  // the source filter) so each pill shows how many sessions it would surface.
  const { sourceCounts, readingCounts } = useMemo(() => countSourcesBlock(
    actorView === 'both' ? enrichedSessions : enrichedSessions.filter(s => (s.actor === 'agent') === (actorView === 'agents')),
    { startIso, endIso },
  ), [enrichedSessions, actorView, startIso, endIso])

  const chains = useMemo(() => buildChains(sessions), [sessions])

  const todayChains = useMemo(() => {
    // Today's chains are most useful when computed across ALL sessions (not just
    // the visible range), so a 7d-preset doesn't trim mid-chain sessions away.
    // Source filter still applies — a "Codex only" view's auto-post-it should
    // reflect Codex activity, not the merged today list.
    const todaySessions = sourceFilteredSessions.filter(
      s => wakingDayBlock(s.startedIso) === todayIso,
    )
    return buildChains(todaySessions)
  }, [sourceFilteredSessions, todayIso])

  const days = useMemo(() => activityDaysBlock({ sessions, chains, startIso, endIso }), [sessions, chains, startIso, endIso])

  const projects = useMemo(() => activityProjectsBlock({ sessions, chains, startIso, endIso }), [sessions, chains, startIso, endIso])

  return {
    todayIso,
    chains,
    todayChains,
    days,
    projects,
    sessions,
    allSessions: mappedSessions,
    loading,
    error,
    preset,
    setPreset,
    customRange,
    setCustomRange,
    sourceFilter,
    actorView,
    setActorView,
    actorCounts,
    touchIsos,
    setSourceFilter,
    readingSource,
    setReadingSource,
    sourceCounts,
    readingCounts,
    startIso,
    endIso,
    refresh,
  }
}
