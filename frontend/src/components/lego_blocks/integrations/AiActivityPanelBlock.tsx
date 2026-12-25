import { Suspense, lazy, useEffect, useMemo, useState, type ReactNode } from 'react'
import { AI_ACTIVITY_PRESETS, useAiActivityBlock } from '@/components/lego_blocks/hooks/shared/useAiActivityBlock'
import { useAiActivityDrillBlock, type AiActivityDrillSourceBlock } from '@/components/lego_blocks/hooks/shared/useAiActivityDrillBlock'
import { useAiActivityHeatmapMenuBlock } from '@/components/lego_blocks/hooks/shared/useAiActivityHeatmapMenuBlock'
import { useProjectsBlock } from '@/components/lego_blocks/hooks/shared/useProjectsBlock'
import { useUILayoutBlock } from '@/components/lego_blocks/hooks/shared/useUILayoutBlock'
import { useHoldForMenuBlock } from '@/components/lego_blocks/hooks/units/useHoldForMenuBlock'
import AiActivityCostLineBlock from '@/components/lego_blocks/integrations/AiActivityCostLineBlock'
import AiActivityDrillDetailBlock from '@/components/lego_blocks/integrations/AiActivityDrillDetailBlock'
import {
  AiActivityActorMenuBlock,
  AiActivityQuickRangeMenuBlock,
  AiActivitySourceMenuBlock,
} from '@/components/lego_blocks/integrations/AiActivityFilterMenusBlock'
import AiActivityPlanUsageBlock from '@/components/lego_blocks/integrations/AiActivityPlanUsageBlock'
import AiActivityHeatmapBlock from '@/components/lego_blocks/units/AiActivityHeatmapBlock'
import AiActivityPanelSectionBlock from '@/components/lego_blocks/units/AiActivityPanelSectionBlock'
import AiActivityProjectChipsBlock from '@/components/lego_blocks/units/AiActivityProjectChipsBlock'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { ChipBlock } from '@/components/lego_blocks/units/ui/ChipBlock'
import { PageBarRowBlock } from '@/components/lego_blocks/units/ui/PageBarBlock'
import { BannerBlock, EmptyStateBlock, ErrorStateBlock, LoadingStateBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import { cn } from '@/lib/utils'
import type { ActivityChain } from '@/services/lego_blocks/units/aiActivityParserBlock'
import { fmtDurationMsBlock, mergedDurationMsBlock } from '@/services/lego_blocks/units/aiActivityStatsBlock'
import { fmtDayMonthBlock, isStripRangeBlock } from '@/services/lego_blocks/units/aiActivityStripBlock'
import { buildProjectKindMapBlock } from '@/services/lego_blocks/units/projectKindBlock'
import { STORAGE_KEYS, getJsonStorageItem, setJsonStorageItem } from '@/services/lego_blocks/units/storageKeyBlock'
import { getVaultWriteAiActivityAnyEnabled } from '@/services/lego_blocks/units/vaultWritePrefsBlock'

// Loaded when drawn: the trend and the totals bring the chart library, which stays out of startup.
const AiActivityTrendSectionBlock = lazy(() => import('@/components/lego_blocks/integrations/AiActivityTrendSectionBlock'))
const AiActivityAggregateBlock = lazy(() => import('@/components/lego_blocks/units/AiActivityAggregateBlock'))
const ManualSessionEditModalBlock = lazy(() => import('@/components/lego_blocks/integrations/ManualSessionEditModalBlock'))

type SectionKey = 'heatmap' | 'trend' | 'planUsage' | 'totals'

const DEFAULT_SECTIONS_OPEN: Record<SectionKey, boolean> = {
  heatmap: true,
  trend: true,
  planUsage: true,
  totals: true,
}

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

type Activity = ReturnType<typeof useAiActivityBlock>

function useSectionsOpen() {
  // Spread over the defaults: a stored value from before a section existed has
  // no key for it, and a missing key would open the card with it collapsed.
  const [sectionsOpen, setSectionsOpen] = useState<Record<SectionKey, boolean>>(() => ({
    ...DEFAULT_SECTIONS_OPEN,
    ...getJsonStorageItem(STORAGE_KEYS.aiActivitySectionsOpen, DEFAULT_SECTIONS_OPEN),
  }))
  const toggleSection = (key: SectionKey) => {
    setSectionsOpen(prev => {
      const next = { ...prev, [key]: !prev[key] }
      setJsonStorageItem(STORAGE_KEYS.aiActivitySectionsOpen, next)
      return next
    })
  }
  return { sectionsOpen, toggleSection }
}

/** Whether hand-logged sessions can be written: gated by any AI-Activity vault-write
 *  opt-in (manual sessions live in the vault ai-activity/ folder, so they ride its
 *  general write permission, not the digests-mirror toggle specifically). Asked again
 *  when the sessions change, so enabling it in Settings reflects without a reload. */
function useManualWriteEnabled(chains: ActivityChain[]): boolean {
  const [manualWriteEnabled, setManualWriteEnabled] = useState(false)
  useEffect(() => {
    let cancelled = false
    void getVaultWriteAiActivityAnyEnabled().then(v => { if (!cancelled) setManualWriteEnabled(v) })
    return () => { cancelled = true }
  }, [chains])
  return manualWriteEnabled
}

/** Three words in the corner say what is in effect — whose, source, then range — and each opens its own short list. */
function PanelFilters({ activity, drill, phonePage }: { activity: Activity; drill: ReturnType<typeof useAiActivityDrillBlock>; phonePage: boolean }) {
  return (
    <div className={cn('flex shrink-0 items-center gap-1', /* a phone page: 44pt words, and 44pt rows in their lists */ phonePage && '[&>span>button]:min-h-11 [&>span>button]:px-3 [&>span>button]:text-body [&_[role=menu]_button]:min-h-11 [&_[role=menu]_button]:text-title')}>
      <AiActivityActorMenuBlock
        value={activity.actorView}
        onChange={next => {
          activity.setActorView(next)
          drill.reset(activity.customRange)
        }}
        counts={activity.actorCounts}
      />
      <AiActivitySourceMenuBlock
        value={activity.sourceFilter}
        onChange={next => {
          activity.setSourceFilter(next)
          drill.reset(activity.customRange)
        }}
        counts={activity.sourceCounts}
        readingValue={activity.readingSource}
        onReadingChange={next => {
          activity.setReadingSource(next)
          drill.reset(activity.customRange)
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
          drill.reset(range)
        }}
        presetOptions={AI_ACTIVITY_PRESETS}
        activePresetId={activity.customRange ? null : activity.preset}
        onSelectPreset={p => {
          activity.setPreset(p)
          // Presets are all rolling ranges ending today, so today is always
          // in range — no clamp needed.
          drill.reset()
        }}
      />
    </div>
  )
}

/** What the figures count: the project picked, or every one but the noise. */
const countedChains = (chains: ActivityChain[], activeProject: string | null) =>
  chains.filter(c => (activeProject ? c.project === activeProject : !(c.project.startsWith('[') && c.project.endsWith(']'))))

/** The days on show, in words. */
function rangeWords({ customRange, preset }: Activity): string {
  if (customRange) return customRange.label
  const days = AI_ACTIVITY_PRESETS.find(({ id }) => id === preset)?.days
  return days ? `Last ${days} days` : 'All days'
}

function DateHeading({ date }: { date: string }) {
  const { day, month, year } = fmtDayMonthBlock(date)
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
}

/** The project filter is global (applies to every view), so its clear-chip lives with the chips
 *  rather than inside any one section. The time is the project's over the whole visible range. */
function ProjectFilterChip({ project, chains, onClear }: { project: string; chains: ActivityChain[]; onClear: () => void }) {
  const duration = useMemo(() => fmtDurationMsBlock(mergedDurationMsBlock(chains.filter(c => c.project === project))), [chains, project])
  return (
    <div className="mt-2">
      <ChipBlock
        on
        size="sm"
        onClick={onClear}
        onRemove={onClear}
        removeLabel="Clear filter"
        title={`Total active time for ${project} across the visible range`}
      >
        {project}
        {duration !== '—' && ` · ${duration}`}
      </ChipBlock>
    </div>
  )
}

/** The views of the days on show, one under the other; `detailOf` is what stands under the one a day was picked in. */
function PanelViews({ activity, counted, drill, activeProject, kindByProject, empty, stripRange, onPage, phonePage, detailOf }: {
  activity: Activity
  /** The chains the totals add up, as the line under the title does. */
  counted: ActivityChain[]
  drill: ReturnType<typeof useAiActivityDrillBlock>
  activeProject: string | null
  kindByProject: ReturnType<typeof buildProjectKindMapBlock>
  empty: boolean
  stripRange: boolean
  onPage: boolean
  phonePage: boolean
  detailOf: (source: AiActivityDrillSourceBlock) => ReactNode
}) {
  const { sectionsOpen, toggleSection } = useSectionsOpen()
  const heatmapMenu = useAiActivityHeatmapMenuBlock({ activity, drill })
  // Section heading for the heatmap. At a week or two the grid becomes a day
  // strip, which already reads as a calendar — "Heatmap" over seven cells is a
  // label for a view that is no longer there. The date of the day in focus is
  // the more useful heading anyway: everything docked under this section is
  // scoped to it.
  const headingDate = drill.date ?? activity.endIso
  const heatmapSectionTitle = useMemo(() => (stripRange ? <DateHeading date={headingDate} /> : 'Heatmap'), [stripRange, headingDate])

  return (
    // All three views stacked as collapsible sections (no more toggle). Each
    // section's drill detail docks under it — the detail appears where you
    // clicked. Only the heatmap carries the day timeline; trend + totals
    // only surface the range summary + table.
    <div
      className={
        cn(onPage ? 'mt-8' : stripRange ? 'mt-[54px]' : 'mt-10', onPage ? 'space-y-10' : 'space-y-14')
      }
    >
      {!empty && <AiActivityPanelSectionBlock touch={phonePage}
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
          selectedDate={drill.date}
          onSelectDate={d => drill.pickDate(d, 'heatmap')}
          selectedRange={drill.range}
          onSelectRange={r => drill.pickRange(r, 'heatmap')}
          kindByProject={kindByProject}
          menuEntries={heatmapMenu}
        />
        {detailOf('heatmap')}
      </AiActivityPanelSectionBlock>}

      {!empty && <AiActivityPanelSectionBlock touch={phonePage}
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
            selectedDate={drill.source === 'trend' ? drill.date : null}
            onSelectDate={d => drill.pickDate(d, 'trend')}
          />
        </Suspense>
        {detailOf('trend')}
      </AiActivityPanelSectionBlock>}

      <AiActivityPlanUsageBlock
        chains={activity.chains}
        allSessions={activity.allSessions}
        days={activity.days}
        filterProject={activeProject}
        hideWhenSilent={empty}
        touch={phonePage}
        open={sectionsOpen.planUsage}
        onToggle={() => toggleSection('planUsage')}
      />

      {!empty && <AiActivityPanelSectionBlock touch={phonePage}
        title="Totals"
        open={sectionsOpen.totals}
        onToggle={() => toggleSection('totals')}
      >
        <Suspense fallback={null}>
          <AiActivityAggregateBlock
            todayIso={activity.todayIso}
            chains={counted} loading={activity.loading}
            filterProject={activeProject}
            onSelectRange={range => drill.pickRange(range, 'totals')}
          />
        </Suspense>
        {detailOf('totals')}
      </AiActivityPanelSectionBlock>}
    </div>
  )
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
  const manualWriteEnabled = useManualWriteEnabled(activity.chains)
  // Real project labels for the manual-session combobox (noise/unknown excluded).
  const knownProjects = useMemo(
    () => activity.projects.filter(p => !p.isNoise && !p.isUnknown).map(p => p.name),
    [activity.projects],
  )
  const hold = useHoldForMenuBlock()
  const [activeProject, setActiveProject] = useState<string | null>(null)
  const drill = useAiActivityDrillBlock({ activity, activeProject, initialDrillToday, onSelectionChange, onSelectChain, deselectNonce })

  const stripRange = isStripRangeBlock(activity.startIso, activity.endIso)
  const counted = useMemo(() => countedChains(activity.chains, activeProject), [activity.chains, activeProject])
  const dates = useMemo(() => activity.days.map(({ date }) => date), [activity.days])

  // Nothing in these days: one moment says so, in place of a strip, a grid and a table with nothing
  // in them. Plan usage has its own readings and stays when it has some.
  const empty = !activity.loading && activity.chains.length === 0
  /** Nothing to draw yet: the charts keep their room and are not shown, or they would look finished and empty. */
  const waiting = activity.loading && activity.chains.length === 0
  // No session at all, ever: then the filters have nothing to choose from either.
  const nothingYet = empty && !activity.error && activity.allSessions.length === 0
  const [loggingSession, setLoggingSession] = useState(false)

  const detailOf = (source: AiActivityDrillSourceBlock) => drill.active && drill.source === source && (
    <AiActivityDrillDetailBlock
      activity={activity}
      drill={drill}
      withTimeline={source === 'heatmap'}
      stripRange={stripRange}
      activeProject={activeProject}
      onSelectProject={setActiveProject}
      onPage={onPage}
      phonePage={phonePage}
      enableGraphPeek={enableGraphPeek}
      manualSessionsEnabled={enableManualSessions ? manualWriteEnabled : undefined}
      knownProjects={knownProjects}
    />
  )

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
        {!nothingYet && <PanelFilters activity={activity} drill={drill} phonePage={phonePage} />}
      </div>
      <AiActivityCostLineBlock label={rangeWords(activity)} chains={counted} allSessions={activity.allSessions} dates={dates} project={activeProject} source={activity.sourceFilter} isBoth={activity.actorView === 'both'} />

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
          action={enableManualSessions && manualWriteEnabled ? { label: 'Log session', onClick: () => setLoggingSession(true), quiet: true } : undefined}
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
            defaultDateIso={drill.date ?? activity.endIso}
            onClose={() => setLoggingSession(false)}
            onSaved={activity.refresh}
          />
        </Suspense>
      )}

      {activeProject && <ProjectFilterChip project={activeProject} chains={activity.chains} onClear={() => setActiveProject(null)} />}

      {activity.error && !empty && (
        <div className="mt-3"><BannerBlock tone="bad">{activity.error}</BannerBlock></div>
      )}

      <PanelViews
        activity={activity}
        counted={counted}
        drill={drill}
        activeProject={activeProject}
        kindByProject={kindByProject}
        empty={empty}
        stripRange={stripRange}
        onPage={onPage}
        phonePage={phonePage}
        detailOf={detailOf}
      />
      </div>
      </div>
    </div>
  )
}
