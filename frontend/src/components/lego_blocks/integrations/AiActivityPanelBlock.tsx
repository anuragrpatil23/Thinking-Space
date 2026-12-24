import { formatTabCountBlock } from '@/services/lego_blocks/units/tabFormatBlock'
import { appLocaleBlock } from '@/services/lego_blocks/units/regionFormatBlock'
import { useHoldForMenuBlock } from '@/components/lego_blocks/hooks/units/useHoldForMenuBlock'
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { usePageBarHeadingBlock } from '@/components/lego_blocks/hooks/units/usePageBarHeadingBlock'
import { PageBarRowBlock } from '@/components/lego_blocks/units/ui/PageBarBlock'
import { cn } from '@/lib/utils'
import {
  STORAGE_KEYS,
  getJsonStorageItem,
  setJsonStorageItem,
} from '@/services/lego_blocks/units/storageKeyBlock'
import {
  useAiActivityBlock,
  AI_ACTIVITY_PRESETS,
} from '@/components/lego_blocks/hooks/shared/useAiActivityBlock'
import { useUILayoutBlock } from '@/components/lego_blocks/hooks/shared/useUILayoutBlock'
import AiActivityHeatmapBlock from '@/components/lego_blocks/units/AiActivityHeatmapBlock'
import {
  fmtDayMonthBlock,
  isStripRangeBlock,
} from '@/services/lego_blocks/units/aiActivityStripBlock'
import { ensureSessionDigestOrch } from '@/services/orchestrators/aiActivitySessionDigestOrch'
import type { ContextMenuEntryBlock } from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import { useProjectsBlock } from '@/components/lego_blocks/hooks/shared/useProjectsBlock'
import { buildProjectKindMapBlock } from '@/services/lego_blocks/units/projectKindBlock'
import AiActivityDrillProjectTotalsBlock from '@/components/lego_blocks/units/AiActivityDrillProjectTotalsBlock'
import AiActivityProjectChipsBlock from '@/components/lego_blocks/units/AiActivityProjectChipsBlock'
import AiPlanUsageSectionBlock, {
  AiPlanUsageProviderToggleBlock,
} from '@/components/lego_blocks/integrations/AiPlanUsageSectionBlock'
import { planUsageProviderIdsBlock, type PlanUsageMoveBlock } from '@/services/lego_blocks/units/aiPlanUsageHistoryBlock'
import { useAiPlanUsageBlock } from '@/components/lego_blocks/hooks/shared/useAiPlanUsageBlock'
import { usePlanUsageMovesBlock } from '@/components/lego_blocks/hooks/units/usePlanUsageMovesBlock'
import { baseSessionIdBlock } from '@/services/orchestrators/aiLimitShareOrch'
import { visibleProvidersBlock, type AiLimitsProviderIdBlock } from '@/services/lego_blocks/units/aiLimitsModelBlock'
// Code-split boundaries: these two pull recharts; keep it out of the startup bundle.
const AiActivityTrendSectionBlock = lazy(() => import('@/components/lego_blocks/integrations/AiActivityTrendSectionBlock'))
import AiActivityDayTableBlock from '@/components/lego_blocks/integrations/AiActivityDayTableBlock'
import AiActivityDayTimelineBlock from '@/components/lego_blocks/units/AiActivityDayTimelineBlock'
const ManualSessionEditModalBlock = lazy(() => import('@/components/lego_blocks/integrations/ManualSessionEditModalBlock'))
const AiActivityAggregateBlock = lazy(() => import('@/components/lego_blocks/units/AiActivityAggregateBlock'))
import {
  AiActivityActorMenuBlock,
  AiActivityQuickRangeMenuBlock,
  AiActivitySourceMenuBlock,
} from '@/components/lego_blocks/integrations/AiActivityFilterMenusBlock'
import {
  fmtDurationMsBlock,
  mergedDurationMsBlock,
} from '@/services/lego_blocks/units/aiActivityStatsBlock'
import type { ActivityChain } from '@/services/lego_blocks/units/aiActivityParserBlock'
import { getVaultWriteAiActivityAnyEnabled } from '@/services/lego_blocks/units/vaultWritePrefsBlock'
import { wakingDayBlock } from '@/services/lego_blocks/units/wakingDayBlock'
import {
  anchorDayBlock,
  dayAfterRolloverBlock,
} from '@/services/lego_blocks/units/aiActivityRangeBlock'
import { ChipBlock } from '@/components/lego_blocks/units/ui/ChipBlock'
import { BannerBlock, EmptyStateBlock, ErrorStateBlock, LoadingStateBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'

/** Which view produced the current drill selection. The detail (table + summary,
 *  plus the day timeline for the heatmap) docks under the section that owns the
 *  selection, so "the detail appears where you clicked" instead of a fixed
 *  bottom slot. Only one selection is ever active, so only one section's detail
 *  is open at a time. */
type DrillSource = 'heatmap' | 'trend' | 'totals'

type SectionKey = 'heatmap' | 'trend' | 'planUsage' | 'totals'

const DEFAULT_SECTIONS_OPEN: Record<SectionKey, boolean> = {
  heatmap: true,
  trend: true,
  planUsage: true,
  totals: true,
}

function fmtDateShort(iso: string): string {
  return new Date(iso + 'T00:00:00').toLocaleDateString(appLocaleBlock(), {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  })
}

/** Pick the project with the most wall-clock time in the drill so the
 *  range-summary card has a sensible focus when no chip is selected.
 *  Ignores noise buckets ([auto-commit], [telegram], etc). */
/** Optional controller hooks that turn the panel into a driver for another
 *  view (the vault graph). Both are undefined on the home canvas, where the
 *  panel is fully self-contained. */
export interface AiActivityGraphControls {
  /** Fires whenever the day/range drill changes: the chains now in focus, plus
   *  a label and whether a drill is active. Drives the graph day-highlight. */
  onSelectionChange?: (chains: ActivityChain[], meta: { label: string; active: boolean }) => void
  /** Fires when a session row is clicked. Drives the graph session-zoom. */
  onSelectChain?: (chain: ActivityChain) => void
  /** Whether to open with today's cell drilled (default true). The graph passes
   *  false so it starts as a plain graph with nothing selected — the user drives
   *  it by clicking a day/session rather than landing on an auto-selection. */
  initialDrillToday?: boolean
  /** Bumped by the graph when it deselects (e.g. a blank-canvas click), so the
   *  card drops its session-row highlight and stays in sync with the graph. */
  deselectNonce?: number
  /** Standalone card (home, not the graph page): let session rows peek into the
   *  graph via ⌘-click / right-click → "Show in graph". Off in graph-controller
   *  mode, where the graph is already on screen and driven inline. */
  enableGraphPeek?: boolean
  /** Standalone card: show the "+ Log session" affordance for hand-logged time
   *  blocks. Actual write ability is further gated by any AI-Activity vault-write
   *  opt-in (the button disables + nudges when both are off). */
  enableManualSessions?: boolean
  /** Where the panel is drawn. 'page' is a full-screen host that supplies its
   *  own title bar, so the panel drops its heading and the desktop-sized gaps
   *  under it; 'card' (default) is the panel inside a card on Home. */
  surface?: 'card' | 'page'
}

export default function AiActivityPanelBlock({
  onSelectionChange,
  onSelectChain,
  initialDrillToday = true,
  deselectNonce,
  enableGraphPeek = false,
  enableManualSessions = false,
  surface = 'card',
}: AiActivityGraphControls = {}) {
  const onPage = surface === 'page'
  const { layout } = useUILayoutBlock()
  // Phone layouts apply only on a page at phone width; the same page opened in
  // a wide window keeps the desktop table and timeline.
  const phonePage = onPage && layout.mode === 'phone'
  const activity = useAiActivityBlock('7d')
  // Work-mix classification. Loaded here rather than in the heatmap so that
  // primitive stays prop-driven; cheap enough to keep unconditional, since the
  // projects list is a handful of records read once.
  const { projects } = useProjectsBlock()
  const kindByProject = useMemo(() => buildProjectKindMapBlock(projects), [projects])
  // Whether hand-logged sessions can be written — gated by any AI-Activity
  // vault-write opt-in (manual sessions live in the vault ai-activity/ folder,
  // so they ride its general write permission, not the digests-mirror toggle
  // specifically). Re-checked after a change so enabling it in Settings
  // reflects without a reload.
  const [manualWriteEnabled, setManualWriteEnabled] = useState(false)
  useEffect(() => {
    let cancelled = false
    void getVaultWriteAiActivityAnyEnabled().then(v => { if (!cancelled) setManualWriteEnabled(v) })
    return () => { cancelled = true }
  }, [activity.chains])
  // Real project labels for the manual-session combobox (noise/unknown excluded).
  const knownProjects = useMemo(
    () => activity.projects.filter(p => !p.isNoise && !p.isUnknown).map(p => p.name),
    [activity.projects],
  )
  const hold = useHoldForMenuBlock()
  // Default drill source is the heatmap (which defaults to today, below), so the
  // panel opens already showing today's timeline + table under the calendar.
  const [drillSource, setDrillSource] = useState<DrillSource>('heatmap')
  // Spread over the defaults: a stored value from before a section existed has
  // no key for it, and a missing key would open the card with it collapsed.
  const [sectionsOpen, setSectionsOpen] = useState<Record<SectionKey, boolean>>(() => ({
    ...DEFAULT_SECTIONS_OPEN,
    ...getJsonStorageItem(STORAGE_KEYS.aiActivitySectionsOpen, DEFAULT_SECTIONS_OPEN),
  }))
  // Plan usage: where the limits stand now, and how the weekly one was spent.
  // Project comes from every session rather than the filtered ones on screen,
  // so narrowing the card to Codex cannot strip the projects off Claude's bars.
  const planUsage = useAiPlanUsageBlock()
  const planUsageMoves = usePlanUsageMovesBlock(activity.chains)
  const projectByBaseSid = useMemo(() => {
    const map = new Map<string, string>()
    for (const s of activity.allSessions) {
      if (s.source !== 'claude-code' && s.source !== 'codex') continue
      if (s.project) map.set(baseSessionIdBlock(s), s.project)
    }
    return map
  }, [activity.allSessions])
  const planUsageDates = useMemo(() => activity.days.map(d => d.date), [activity.days])
  // The plan limit is one pool the person and their agents share, so the chart
  // always shows both — whatever the actor view — with the agents' part
  // hatched. A move is credited to whichever window of its session was running
  // when it was read: the latest one started by then.
  const actorOfMove = useMemo(() => {
    const starts = new Map<string, Array<{ ms: number; agent: boolean }>>()
    for (const s of activity.allSessions) {
      if (s.source !== 'claude-code' && s.source !== 'codex') continue
      const sid = baseSessionIdBlock(s)
      const arr = starts.get(sid) ?? []
      arr.push({ ms: Date.parse(s.startedIso), agent: s.actor === 'agent' })
      starts.set(sid, arr)
    }
    for (const arr of starts.values()) arr.sort((a, b) => a.ms - b.ms)
    return (move: PlanUsageMoveBlock): 'me' | 'agent' => {
      const arr = move.baseSid ? starts.get(move.baseSid) : undefined
      if (!arr || arr.length === 0) return 'me'
      const t = move.t * 1000
      let pick = arr[0]
      for (const w of arr) {
        if (w.ms <= t) pick = w
        else break
      }
      return pick.agent ? 'agent' : 'me'
    }
  }, [activity.allSessions])
  // The section hides outright when no provider has a meter or a history to
  // show — someone who uses neither tool, or a device with no capture. One
  // provider is on screen at a time, for the meters and the graph together.
  const planUsageProviderIds = useMemo(
    () => planUsageProviderIdsBlock(planUsage.providers, planUsageMoves),
    [planUsage.providers, planUsageMoves],
  )
  const [chosenPlanProvider, setChosenPlanProvider] = useState<AiLimitsProviderIdBlock | null>(null)
  const planUsageProvider =
    chosenPlanProvider && planUsageProviderIds.includes(chosenPlanProvider)
      ? chosenPlanProvider
      : (planUsageProviderIds[0] ?? null)
  const toggleSection = (key: SectionKey) => {
    setSectionsOpen(prev => {
      const next = { ...prev, [key]: !prev[key] }
      setJsonStorageItem(STORAGE_KEYS.aiActivitySectionsOpen, next)
      return next
    })
  }
  const [activeProject, setActiveProject] = useState<string | null>(null)
  const [selectedDate, setSelectedDate] = useState<string | null>(() =>
    // Default the heatmap drill-down to today so the panel opens already
    // showing "what I did with AI today" instead of an empty drill area. The
    // graph opts out (initialDrillToday=false) so it starts as a plain graph.
    initialDrillToday ? activity.todayIso : null,
  )
  const [selectedRange, setSelectedRange] = useState<{ startIso: string; endIso: string } | null>(
    null,
  )

  // The card stays open overnight: when the date changes, a card that was on
  // today follows it. The graph opts out, as it does of the initial drill.
  const { todayIso, startIso: rangeStartIso, endIso: rangeEndIso } = activity
  const lastTodayRef = useRef(todayIso)
  useEffect(() => {
    const previous = lastTodayRef.current
    if (previous === todayIso) return
    lastTodayRef.current = todayIso
    if (!initialDrillToday) return
    setSelectedDate(selected =>
      dayAfterRolloverBlock(selected, previous, todayIso, {
        startIso: rangeStartIso,
        endIso: rangeEndIso,
      }),
    )
  }, [todayIso, rangeStartIso, rangeEndIso, initialDrillToday])

  const drillChains = useMemo(() => {
    let base: ActivityChain[] = []
    if (selectedDate) {
      base = activity.chains.filter(c => wakingDayBlock(c.startedIso) === selectedDate)
    } else if (selectedRange) {
      base = activity.chains.filter(c => {
        const localDay = wakingDayBlock(c.startedIso)
        return localDay >= selectedRange.startIso && localDay <= selectedRange.endIso
      })
    } else {
      return []
    }
    // Project chip acts as a hard filter on the drill (timeline + table +
    // summary), not just a row highlight — the "project active time" chip
    // already reports the range total, so the drill should match.
    if (activeProject) base = base.filter(c => c.project === activeProject)
    return base
  }, [activity.chains, selectedDate, selectedRange, activeProject])

  // Section heading for the heatmap. At a week or two the grid becomes a day
  // strip, which already reads as a calendar — "Heatmap" over seven cells is a
  // label for a view that is no longer there. The date of the day in focus is
  // the more useful heading anyway: everything docked under this section is
  // scoped to it.
  const stripRange = isStripRangeBlock(activity.startIso, activity.endIso)
  const headingDate = selectedDate ?? activity.endIso
  const heatmapSectionTitle = useMemo(() => {
    if (!stripRange) return 'Heatmap'
    const { day, month, year } = fmtDayMonthBlock(headingDate)
    return (
      // One size, two weights: the day in full-strength semibold, the month
      // beside it lighter and quieter. Earlier cuts set the numeral at display
      // scale with a smaller month in spaced capitals — three sizes on three
      // different lines, which read as loose parts rather than as a date.
      <span className="flex items-baseline gap-3 text-hero leading-none tracking-[-0.03em]">
        <span className="font-normal text-foreground/60">{month}</span>
        <span className="font-semibold tabular-nums text-foreground">{day}</span>
        {year && <span className="font-normal text-foreground/60">{year}</span>}
      </span>
    )
  }, [stripRange, headingDate])

  const drillTitle = selectedDate
    ? fmtDateShort(selectedDate)
    : selectedRange
      ? `${fmtDateShort(selectedRange.startIso)} → ${fmtDateShort(selectedRange.endIso)}`
      : ''

  // Nothing in these days: one moment says so, in place of a strip, a grid and a table with nothing
  // in them. Plan usage has its own readings and stays when it has some.
  const empty = !activity.loading && activity.chains.length === 0
  /** Nothing to draw yet: the charts keep their room and are not shown, or they would look finished and empty. */
  const waiting = activity.loading && activity.chains.length === 0
  // No session at all, ever: then the filters have nothing to choose from either.
  const nothingYet = empty && !activity.error && activity.allSessions.length === 0
  // Plan usage would only say the same once more: no meter now, and nothing used in these days.
  const planUsageSilent = useMemo(() => {
    if (visibleProvidersBlock(planUsage.providers).some(p => p.id === planUsageProvider)) return false
    return !planUsageMoves.some(m => m.provider === planUsageProvider && m.pct > 0 && planUsageDates.includes(wakingDayBlock(m.t * 1000)))
  }, [planUsage.providers, planUsageMoves, planUsageProvider, planUsageDates])
  const [loggingSession, setLoggingSession] = useState(false)

  // Whether an instant falls in the drilled day or range — for counting touches.
  const inDrillWindow = useCallback(
    (iso: string) => {
      if (selectedDate) {
        return wakingDayBlock(iso) === selectedDate
      }
      if (selectedRange) {
        const localDay = wakingDayBlock(iso)
        return localDay >= selectedRange.startIso && localDay <= selectedRange.endIso
      }
      return false
    },
    [selectedDate, selectedRange],
  )

  const drillSummary = useMemo(() => {
    if (drillChains.length === 0) return undefined
    const msgs = drillChains.reduce((n, c) => n + c.msgCount, 0)
    const sessions = drillChains.reduce((n, c) => n + c.sessions.length, 0)
    // Your time and the agents' are reported side by side, never as one
    // figure: they measure different things.
    const durLabel =
      activity.actorView === 'both'
        ? `you ${fmtDurationMsBlock(mergedDurationMsBlock(drillChains.filter(c => c.actor !== 'agent')))} · agents ${fmtDurationMsBlock(mergedDurationMsBlock(drillChains.filter(c => c.actor === 'agent')))}`
        : fmtDurationMsBlock(mergedDurationMsBlock(drillChains))
    const touches = activity.touchIsos.filter(t => drillChains.length > 0 && inDrillWindow(t)).length
    const base = `${phonePage ? `${drillChains.length} ${drillChains.length === 1 ? 'piece' : 'pieces'} of work` : formatTabCountBlock(drillChains.length, 'chain')} · ${formatTabCountBlock(sessions, 'session')} · ${formatTabCountBlock(msgs, 'message')} · ${durLabel}${touches > 0 ? ` · ${touches} touch${touches === 1 ? '' : 'es'}` : ''}`
    // With a project filter active, append how much of the selection's
    // wall-clock time belongs to that project.
    if (activeProject) {
      const projChains = drillChains.filter(c => c.project === activeProject)
      const projDur = fmtDurationMsBlock(mergedDurationMsBlock(projChains))
      return `${base} — ${activeProject}: ${projDur}`
    }
    return base
  }, [drillChains, activeProject, activity.actorView, activity.touchIsos, inDrillWindow, phonePage])

  // Project-filter stats across the whole visible range (independent of the
  // drill selection) — surfaced next to the "clear filter" chip.
  const activeProjectRangeDuration = useMemo(() => {
    if (!activeProject) return null
    const projChains = activity.chains.filter(c => c.project === activeProject)
    return fmtDurationMsBlock(mergedDurationMsBlock(projChains))
  }, [activity.chains, activeProject])

  // Chains feeding the totals view: project filter wins; otherwise everything
  // except noise buckets so totals agree with the totals strip + chips.
  const aggregateChains = useMemo(() => {
    if (activeProject) return activity.chains.filter(c => c.project === activeProject)
    return activity.chains.filter(
      c => !(c.project.startsWith('[') && c.project.endsWith(']')),
    )
  }, [activity.chains, activeProject])

  // Bulk digest regeneration for whatever the heatmap has selected.
  //
  // `refresh: true` is the point: it bypasses both the cache and the settle
  // guard, which is right for a human asking for it and wrong for anything
  // automatic. Sequential rather than fanned out — the queue caps at two
  // anyway, and firing 200 promises at once only makes the queue view unreadable.
  const [regenState, setRegenState] = useState<{ done: number; total: number } | null>(null)
  async function regenerateDigestsForSelection() {
    const sessions = drillChains.flatMap(c => c.sessions)
    if (sessions.length === 0) return
    setRegenState({ done: 0, total: sessions.length })
    try {
      for (let i = 0; i < sessions.length; i++) {
        await ensureSessionDigestOrch(sessions[i], { refresh: true }).catch(() => null)
        setRegenState({ done: i + 1, total: sessions.length })
      }
      activity.refresh()
    } finally {
      setRegenState(null)
    }
  }

  function clearDrill() {
    setSelectedDate(null)
    setSelectedRange(null)
  }

  // Selection setters that also record which view produced the selection, so the
  // detail docks under that section. Passing null clears the drill entirely.
  function drillToDate(date: string | null, source: DrillSource) {
    if (!date) {
      clearDrill()
      return
    }
    setSelectedRange(null)
    setSelectedDate(date)
    setDrillSource(source)
  }
  function drillToRange(
    range: { startIso: string; endIso: string } | null,
    source: DrillSource,
  ) {
    if (!range) {
      clearDrill()
      return
    }
    setSelectedDate(null)
    setSelectedRange(range)
    setDrillSource(source)
  }

  // On any range/source change, re-anchor the drill to today's heatmap cell
  // instead of clearing it — the panel should always land on "what I did with
  // AI today," matching how it first opens. When today falls outside the new
  // range (e.g. "last week" or a past custom range), anchor on the latest
  // in-range day so the drill still points at something the heatmap shows.
  function resetDrillToToday(range?: { startIso: string; endIso: string } | null) {
    // When the panel opts out of an initial today-drill (the graph), a range
    // change clears the drill rather than re-anchoring to today, so the graph
    // stays plain until the user explicitly picks a day/session.
    if (!initialDrillToday) {
      drillToDate(null, 'heatmap')
      return
    }
    drillToDate(anchorDayBlock(wakingDayBlock(new Date()), range), 'heatmap')
  }

  const drillActive = selectedDate != null || selectedRange != null

  // ── Graph-controller wiring (no-op on the home canvas) ─────────────────────
  // The session currently driving the graph lens; cleared whenever the drilled
  // day/range changes so a stale row doesn't stay lit under a new day.
  const [selectedChainKey, setSelectedChainKey] = useState<string | null>(null)
  useEffect(() => {
    setSelectedChainKey(null)
  }, [selectedDate, selectedRange])
  // Drop the row highlight when the graph deselects. Skip the mount run so we
  // don't clobber anything on first render (and so the standalone view, which
  // never bumps the nonce, is unaffected).
  const firstDeselectRef = useRef(true)
  useEffect(() => {
    if (firstDeselectRef.current) {
      firstDeselectRef.current = false
      return
    }
    setSelectedChainKey(null)
  }, [deselectNonce])
  // Push the current day/range drill up to the graph so it can highlight the
  // notes that day's sessions touched. drillChains is memoized, so this only
  // fires when the selection actually changes.
  useEffect(() => {
    onSelectionChange?.(drillChains, { label: drillTitle, active: drillActive })
  }, [drillChains, drillActive, drillTitle, onSelectionChange])
  const handleSelectChain = (chain: ActivityChain) => {
    setSelectedChainKey(chain.key)
    onSelectChain?.(chain)
  }

  // The drill detail — timeline (heatmap/day only), range summary, and table.
  // Returns JSX (not a component) so React keeps the table's scroll position
  // stable across re-renders instead of remounting it.
  function renderDrillDetail(withTimeline: boolean) {
    return (
      // The roomier rhythm belongs to the strip, where a display-scale date
      // heads the section and the tighter original spacing reads as cramped
      // under it. The grid keeps the spacing it always had.
      <div
        className={cn(
          // No rule in strip mode. At the tighter grid spacing the line is what
          // separates the drill from the view above it; with 40px of air on
          // either side it separates nothing and just floats there. Space or
          // rule — not both at this scale. (A tighter ~32px step was tried
          // 2026-10-08 and read as busy; the air is what lets each block be
          // looked at on its own.)
          //
          // The top margin is tuned so the readout line → timeline gap equals
          // the date heading → day row gap above it (both ~59px from the
          // bottom of the text to the top of the marks). They are built from
          // different pieces — section margin + strip padding up there, readout
          // slack + this margin down here — so change one and re-measure the
          // other.
          stripRange ? 'mt-10 space-y-12 pt-[11px]' : 'mt-4 space-y-5 border-t border-border/30 pt-3',
        )}
      >
        {/* Timeline and the per-project totals under it are one unit: the
            totals row names the colors in the bars above it, so it reads as
            that chart's legend and has to sit close to it. The wide gap belongs
            between this pair and the table, not inside it. */}
        <div className={stripRange ? 'space-y-3' : 'space-y-5'}>
          {withTimeline && selectedDate && drillChains.length > 0 && (
            <AiActivityDayTimelineBlock
              dateIso={selectedDate}
              chains={drillChains}
              touchIsos={activity.touchIsos}
              highlightProject={activeProject}
              fitActive={phonePage}
            />
          )}
          {/* Per-project time totals for the drill — the compact, at-a-glance
              replacement for the AI range summary. The table below is the
              granular session breakdown; clicking a project filters to it. */}
          {drillChains.length > 0 && (
            // Pulled out by the 4px each legend entry pads itself with, so its
            // first dot sits under the timeline's first gridline and the total
            // ends under its last.
            <div className="-mx-1" data-activity-names="">
              <AiActivityDrillProjectTotalsBlock
                chains={drillChains}
                activeProject={activeProject}
                onSelectProject={setActiveProject}
              />
            </div>
          )}
        </div>
        {/* Table is the only scrolling region — keeps the section header/chart
            pinned so context stays visible while you scan a multi-day drill.
            Wheel-capture stops the canvas from panning underneath while the
            cursor is over an overflowing table. */}
        {/* The table steps back out of the day view's 12px inset to the card's
            own margin: it is a bordered box with its own cell padding, and
            inset twice its rows lost width they need for the topic column. */}
        <div className={stripRange && withTimeline && !onPage ? '-mx-3' : undefined}>
        <DrillTableScroll>
          <AiActivityDayTableBlock
            title={drillTitle}
            stacked={phonePage}
            // Under the strip the date heading already says "8th Oct", so the
            // table's own line adds the one thing that heading leaves out —
            // the weekday — instead of repeating the date. A range keeps its
            // full title; nothing above spells a range out.
            heading={
              withTimeline && stripRange && selectedDate
                ? new Date(selectedDate + 'T00:00:00').toLocaleDateString(appLocaleBlock(), {
                    weekday: 'long',
                  })
                : undefined
            }
            chains={drillChains} loading={activity.loading}
            summary={drillSummary}
            highlightProject={activeProject}
            onReadingEdited={activity.refresh}
            onSelectChain={onSelectChain ? handleSelectChain : undefined}
            selectedChainKey={selectedChainKey}
            enableGraphPeek={enableGraphPeek}
            manualSessionsEnabled={enableManualSessions ? manualWriteEnabled : undefined}
            knownProjects={knownProjects}
            onManualChanged={activity.refresh}
          />
        </DrillTableScroll>
        </div>
      </div>
    )
  }

  return (
    <div {...hold} className={cn('flex flex-col [@media(pointer:coarse)]:select-none', /* one list of names, on top */ phonePage && '[&_[data-activity-names]]:hidden')} data-ltm-ai-activity-panel="" data-ltm-ai-activity-loading={activity.loading ? '' : undefined}>
      {/* Header — title, range pills, totals. Content below flows naturally
          and the surrounding container (canvas tile / page section) grows to
          fit; no internal scroll. */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {/* A page host names the panel in its own title bar. */}
        {!onPage && (
          <h3 className="w-full text-lead leading-6 font-semibold text-foreground sm:w-auto sm:flex-1">AI activity</h3>
        )}
        {/* Three words in the corner say what is in effect — whose, source, then range
            — and each opens its own short list. */}
        {!nothingYet && <div className={cn('flex shrink-0 items-center gap-1', /* a phone page: 44pt words, and 44pt rows in their lists */ phonePage && '[&>span>button]:min-h-11 [&>span>button]:px-3 [&>span>button]:text-body [&_[role=menu]_button]:min-h-11 [&_[role=menu]_button]:text-title')}>
          <AiActivityActorMenuBlock
            value={activity.actorView}
            onChange={next => {
              activity.setActorView(next)
              resetDrillToToday(activity.customRange)
            }}
            counts={activity.actorCounts}
          />
          <AiActivitySourceMenuBlock
            value={activity.sourceFilter}
            onChange={next => {
              activity.setSourceFilter(next)
              resetDrillToToday(activity.customRange)
            }}
            counts={activity.sourceCounts}
            readingValue={activity.readingSource}
            onReadingChange={next => {
              activity.setReadingSource(next)
              resetDrillToToday(activity.customRange)
            }}
            readingCounts={activity.readingCounts}
          />
          <AiActivityQuickRangeMenuBlock
            label={
              activity.customRange?.label ??
              AI_ACTIVITY_PRESETS.find(p => p.id === activity.preset)?.label ??
              activity.preset
            }
            activeId={activity.customRange?.id ?? null}
            onSelect={range => {
              activity.setCustomRange(range)
              resetDrillToToday(range)
            }}
            presetOptions={AI_ACTIVITY_PRESETS}
            activePresetId={activity.customRange ? null : activity.preset}
            onSelectPreset={p => {
              activity.setPreset(p)
              // Presets are all rolling ranges ending today, so today is always
              // in range — no clamp needed.
              resetDrillToToday()
            }}
          />
        </div>}
      </div>

      {/* One vertical step down the top of the card: title → project list →
          date heading → day row are each ~52px apart, measured from the bottom
          of one block's ink to the top of the next. The three margins differ
          (52 here, 54 on the sections wrapper, 44 on the strip section's body)
          only because each block carries different padding of its own. */}
      <div className={cn('relative', onPage ? 'mt-5' : 'mt-[52px]')}>
      {waiting && <div className="absolute inset-x-0 top-0"><LoadingStateBlock bare rows={8} label="Reading the sessions" /></div>}
      <div className={cn(waiting && 'invisible')}>
      {/* 5px, not the day view's 12: each chip carries 7px of its own padding
          and border before its dot, so this is what puts the dots on the line
          the date numeral and day row start on, and the durations on the line
          the timeline ends on. */}
      {empty && activity.error ? (
        <ErrorStateBlock fill title="The sessions could not be read" description={activity.error} onRetry={activity.refresh} />
      ) : empty ? (
        <EmptyStateBlock
          fill
          icon={APP_ICONS.session}
          title={nothingYet ? 'No AI sessions yet' : 'No sessions in these days'}
          description={nothingYet ? 'Your sessions with Claude Code or Codex show up here.' : undefined}
          action={enableManualSessions && manualWriteEnabled ? { label: 'Log session', onClick: () => setLoggingSession(true) } : undefined}
        />
      ) : (
        <div className="px-[5px]">
          <AiActivityProjectChipsBlock
            projects={activity.projects}
            activeProject={activeProject}
            onSelect={setActiveProject}
            shape={phonePage ? 'short' : 'grid'}
          />
          {phonePage && <PageBarRowBlock><AiActivityProjectChipsBlock projects={activity.projects} activeProject={activeProject} onSelect={setActiveProject} shape="line" /></PageBarRowBlock>}
        </div>
      )}
      {loggingSession && (
        <Suspense fallback={null}>
          <ManualSessionEditModalBlock
            record={null}
            knownProjects={knownProjects}
            defaultDateIso={selectedDate ?? activity.endIso}
            onClose={() => setLoggingSession(false)}
            onSaved={activity.refresh}
          />
        </Suspense>
      )}

      {/* Project filter is global (applies to every view), so its clear-chip
          lives with the chips rather than inside any one section. */}
      {activeProject && (
        <div className="mt-2">
          <ChipBlock
            on
            size="sm"
            onClick={() => setActiveProject(null)}
            onRemove={() => setActiveProject(null)}
            removeLabel="Clear filter"
            title={`Total active time for ${activeProject} across the visible range`}
          >
            {activeProject}
            {activeProjectRangeDuration && activeProjectRangeDuration !== '—' && ` · ${activeProjectRangeDuration}`}
          </ChipBlock>
        </div>
      )}

      {activity.error && !empty && (
        <div className="mt-3"><BannerBlock tone="bad">{activity.error}</BannerBlock></div>
      )}

      {/* All three views stacked as collapsible sections (no more toggle). Each
          section's drill detail docks under it — the detail appears where you
          clicked. Only the heatmap carries the day timeline; trend + totals
          only surface the range summary + table. */}
      <div
        className={
          cn(onPage ? 'mt-8' : stripRange ? 'mt-[54px]' : 'mt-10', onPage ? 'space-y-10' : 'space-y-14')
        }
      >
        {!empty && <PanelSection touch={phonePage}
          title={heatmapSectionTitle}
          // px-3: the day view's body takes the same 12px inset as its date
          // heading, both sides. Only this section — Trend and Totals run to
          // the card's own margin.
          // A page has its own side margin and no room to give a second one:
          // without the inset, seven day cells fit an iPhone's width.
          bodyClassName={stripRange ? (onPage ? 'mt-8' : 'mt-11 px-3') : undefined}
          flush={onPage}
          open={sectionsOpen.heatmap}
          onToggle={() => toggleSection('heatmap')}
        >
          <AiActivityHeatmapBlock fillWidth={phonePage}
            todayIso={activity.todayIso}
            days={activity.days}
            loading={activity.loading}
            startIso={activity.startIso}
            endIso={activity.endIso}
            filterProject={activeProject}
            selectedDate={selectedDate}
            onSelectDate={d => drillToDate(d, 'heatmap')}
            selectedRange={selectedRange}
            onSelectRange={r => drillToRange(r, 'heatmap')}
            kindByProject={kindByProject}
            menuEntries={
              /* Select-all-days is a heatmap interaction, so it lives in the
                 heatmap's own right-click menu rather than as a chip in the
                 section header. Toggles: drills every day in the visible range,
                 then clears back to today. */
              (() => {
                const rangeStart = activity.customRange?.startIso ?? activity.startIso
                const rangeEnd = activity.customRange?.endIso ?? activity.endIso
                const wholeRangeSelected =
                  drillSource === 'heatmap' &&
                  selectedRange?.startIso === rangeStart &&
                  selectedRange?.endIso === rangeEnd
                const label = activity.customRange?.label ?? activity.preset
                const sessionCount = drillChains.reduce((n, c) => n + c.sessions.length, 0)
                return [
                  sessionCount > 0 && {
                    key: 'regenerate-digests',
                    label: regenState
                      ? `Regenerating ${regenState.done}/${regenState.total}…`
                      : `Regenerate ${sessionCount} session digest${sessionCount === 1 ? '' : 's'} for ${drillTitle}`,
                    disabled: Boolean(regenState),
                    onClick: () => { void regenerateDigestsForSelection() },
                  },
                  {
                    key: 'select-all-days',
                    label: wholeRangeSelected
                      ? 'Clear the range drill'
                      : `Select every day in ${label}`,
                    onClick: () => {
                      if (wholeRangeSelected) {
                        clearDrill()
                      } else {
                        drillToRange({ startIso: rangeStart, endIso: rangeEnd }, 'heatmap')
                      }
                    },
                  },
                ].filter(Boolean) as ContextMenuEntryBlock[]
              })()
            }
          />
          {drillSource === 'heatmap' && drillActive && renderDrillDetail(true)}
        </PanelSection>}

        {!empty && <PanelSection touch={phonePage}
          title="Trend"
          open={sectionsOpen.trend}
          onToggle={() => toggleSection('trend')}
        >
          <Suspense fallback={null}>
            <AiActivityTrendSectionBlock
              todayIso={activity.todayIso}
              days={activity.days}
              chains={activity.chains}
              projects={activity.projects}
              filterProject={activeProject}
              kindByProject={kindByProject}
              selectedDate={drillSource === 'trend' ? selectedDate : null}
              onSelectDate={d => drillToDate(d, 'trend')}
            />
          </Suspense>
          {drillSource === 'trend' && drillActive && renderDrillDetail(false)}
        </PanelSection>}

        {planUsageProvider && !(empty && planUsageSilent) && (
          <PanelSection touch={phonePage}
            title="Plan usage"
            // More air under the heading than Trend takes: the first thing
            // here is a line of hairline meters, and at Trend's 12px they read
            // as part of the heading row rather than as the section's content.
            bodyClassName="mt-8"
            open={sectionsOpen.planUsage}
            onToggle={() => toggleSection('planUsage')}
            headerRight={
              sectionsOpen.planUsage ? (
                <AiPlanUsageProviderToggleBlock
                  ids={planUsageProviderIds}
                  value={planUsageProvider}
                  onChange={setChosenPlanProvider}
                />
              ) : undefined
            }
          >
            <AiPlanUsageSectionBlock
              provider={planUsageProvider}
              planUsage={planUsage}
              moves={planUsageMoves}
              projectByBaseSid={projectByBaseSid}
              actorOfMove={actorOfMove}
              dates={planUsageDates}
              filterProject={activeProject}
            />
          </PanelSection>
        )}

        {!empty && <PanelSection touch={phonePage}
          title="Totals"
          open={sectionsOpen.totals}
          onToggle={() => toggleSection('totals')}
        >
          <Suspense fallback={null}>
            <AiActivityAggregateBlock
              todayIso={activity.todayIso}
              chains={aggregateChains} loading={activity.loading}
              filterProject={activeProject}
              onSelectRange={range => drillToRange(range, 'totals')}
            />
          </Suspense>
          {drillSource === 'totals' && drillActive && renderDrillDetail(false)}
        </PanelSection>}
      </div>
      </div>
      </div>
    </div>
  )
}

/** Collapsible section wrapper for the three AI-activity views. Header is a
 *  full-width toggle; an optional right-slot holds a section-scoped control
 *  (e.g. the heatmap's "select all days"). Collapsed hides the whole body,
 *  including any drill detail docked inside it. */
function PanelSection({
  title,
  open,
  onToggle,
  headerRight,
  bodyClassName,
  flush = false, touch = false,
  children,
}: {
  /** Drop the heading's 12px inset — for a host whose own margin is the only
   *  one the section should have. */
  flush?: boolean; /** A phone page: the heading is a 44pt row on the page's own margin. */ touch?: boolean
  title: React.ReactNode
  open: boolean
  onToggle: () => void
  headerRight?: React.ReactNode
  /** Overrides the body's top margin — a display-scale title needs more air
   *  under it than a 14px one does. */
  bodyClassName?: string
  children: React.ReactNode
}) {
  const inBar = usePageBarHeadingBlock<HTMLSpanElement>(typeof title === 'string' ? 'section' : null)
  return (
    <div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onToggle}
          // Section headings are set in a little from the card's edge; hard
          // against it, the date numeral looked cramped by the border. All
          // three share the inset so the headings line up with each other.
          className={cn(
            'ltm-touch-reach flex flex-1 items-center gap-1.5 text-foreground/70 hover:text-foreground',
            !flush && !touch && 'pl-3', touch && 'min-h-11',
          )}
          aria-expanded={open}
        >
          {typeof title === 'string' ? (
            <span ref={inBar} className="text-reading leading-5 font-semibold tracking-tight">{title}</span>
          ) : (
            title
          )}
          {/* After the title, not before it: leading, the chevron took the
              card's left edge and pushed the heading a chevron's width in from
              the line every block below it starts on. */}
          <ChevronDown
            className={cn(
              'h-4 w-4 shrink-0 opacity-60 transition-transform',
              // A display-size title needs the chevron held further off than a
              // 14px one does, or it reads as the last glyph of the date.
              typeof title !== 'string' && 'ml-3.5',
              !open && '-rotate-90',
            )}
          />
        </button>
        {headerRight}
      </div>
      {open && <div className={bodyClassName ?? 'mt-3'}>{children}</div>}
    </div>
  )
}

// Very high cap — practically "grow with the content" for normal usage. The
// card is intended to expand and push the canvas world; internal scroll is
// only the safety valve for pathological "select all + full year" drills.
const DRILL_TABLE_MAX_HEIGHT = 3200

function DrillTableScroll({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement | null>(null)
  const [overflowing, setOverflowing] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const update = () => setOverflowing(el.scrollHeight - el.clientHeight > 1)
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  useEffect(() => {
    if (!overflowing) return
    const el = ref.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.stopPropagation()
      const atTop = el.scrollTop <= 0
      const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 1
      // Let the canvas keep receiving wheel at the natural end of scroll so
      // you can pan past the card once you've scrolled to the boundary.
      if ((e.deltaY < 0 && atTop) || (e.deltaY > 0 && atBottom)) return
      e.preventDefault()
      el.scrollTop += e.deltaY
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [overflowing])
  return (
    <div
      ref={ref}
      style={{
        maxHeight: DRILL_TABLE_MAX_HEIGHT,
        overflowY: 'auto',
      }}
    >
      {children}
    </div>
  )
}
