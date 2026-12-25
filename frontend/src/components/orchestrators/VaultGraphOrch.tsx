// 1) Imports
import { cn } from '@/lib/utils'
import { usePageGroundBlock } from '@/components/lego_blocks/hooks/units/usePageGroundBlock'
import { formatTabCountBlock } from '@/services/lego_blocks/units/tabFormatBlock'
import { useRouteActivityListenerBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Activity, Flame, Info } from 'lucide-react'
import { Button } from '@/components/lego_blocks/units/ui/button'
import VaultGraphCanvasBlock from '@/components/lego_blocks/units/VaultGraphCanvasBlock'
import { vaultGraphEmphasisMatch, type VaultGraphEmphasis } from '@/components/lego_blocks/units/vaultGraphViewBlock'
import { VaultGraphFolderMenuBlock } from '@/components/lego_blocks/units/VaultGraphFolderMenuBlock'
import VaultGraphTimelineBlock from '@/components/lego_blocks/units/VaultGraphTimelineBlock'
import { getProjectColor } from '@/components/lego_blocks/units/aiActivityColorsBlock'
import { useMarkdownViewer } from '@/components/lego_blocks/hooks/useMarkdownViewer'
import { useVaultGraphLensBlock } from '@/components/lego_blocks/hooks/shared/useVaultGraphLensBlock'
import { useVaultGraphReplayBlock } from '@/components/lego_blocks/hooks/shared/useVaultGraphReplayBlock'
import { useDarkModeClassBlock } from '@/components/lego_blocks/hooks/shared/useDarkModeClassBlock'
import { addGlobalSyncRefreshListenerBlock } from '@/services/lego_blocks/units/globalSyncRefreshBlock'
import {
  loadVaultGraph,
  type VaultGraphData,
  type VaultGraphNode,
} from '@/services/orchestrators/vaultGraphOrch'
import { ChipBlock } from '@/components/lego_blocks/units/ui/ChipBlock'
import { EmptyStateBlock, ErrorStateBlock, LoadingStateBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { VAULT_GRAPH_NAV_ITEM } from '@/components/lego_blocks/units/appShellPartsBlock'

// The AI-activity card pulls the heatmap/table stack (and recharts through its
// own lazy boundaries); load it only when the drawer opens so it never lands in
// the graph route's initial chunk.
const AiActivityPanelBlock = lazy(
  () => import('@/components/lego_blocks/integrations/AiActivityPanelBlock'),
)

// 2) What is counted
/** What of the graph is in sight and how much of it there is, for the line above it and the timeline below. */
function useGraphCounts({ data, focusedProjects, isDark, emphasis, scrubMs }: {
  data: VaultGraphData | null
  focusedProjects: ReadonlySet<string>
  isDark: boolean
  emphasis: VaultGraphEmphasis
  scrubMs: number
}) {
  // The canvas still filters by a hidden set; every folder not ticked is hidden
  // (none, when none is ticked).
  const hiddenProjects = useMemo<ReadonlySet<string>>(() => {
    if (focusedProjects.size === 0) return new Set()
    const hidden = new Set<string>()
    for (const project of data?.projects ?? []) {
      if (!focusedProjects.has(project)) hidden.add(project)
    }
    return hidden
  }, [focusedProjects, data])

  const projectColors = useMemo(() => {
    const map = new Map<string, string>()
    for (const project of data?.projects ?? []) {
      map.set(project, getProjectColor(project, isDark).stroke)
    }
    return map
  }, [data, isDark])

  const visibleNodes = useMemo(() => {
    if (!data) return []
    return data.nodes.filter(node => !hiddenProjects.has(node.project))
  }, [data, hiddenProjects])

  const visibleBirths = useMemo(
    () => visibleNodes.map(node => node.birthMs).sort((a, b) => a - b),
    [visibleNodes],
  )

  const unabsorbedCount = useMemo(
    () => visibleNodes.filter(node => vaultGraphEmphasisMatch({ mode: 'unabsorbed' }, node)).length,
    [visibleNodes],
  )

  const emphasisCount = useMemo(() => {
    if (emphasis.mode === 'none') return null
    return visibleNodes.filter(node => vaultGraphEmphasisMatch(emphasis, node)).length
  }, [visibleNodes, emphasis])

  const bornCount = useMemo(() => {
    // visibleBirths is sorted — count entries at or before the playhead.
    let lo = 0
    let hi = visibleBirths.length
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (visibleBirths[mid] <= scrubMs) lo = mid + 1
      else hi = mid
    }
    return lo
  }, [visibleBirths, scrubMs])

  const projectCounts = useMemo(() => {
    const counts = new Map<string, number>()
    if (!data) return counts
    for (const node of data.nodes) {
      counts.set(node.project, (counts.get(node.project) ?? 0) + 1)
    }
    return counts
  }, [data])

  return { hiddenProjects, projectColors, projectCounts, visibleBirths, bornCount, unabsorbedCount, emphasisCount }
}

/** How many files and links are drawn, and what is missing from it. */
function GraphCount({ data, lit, born, shown }: { data: VaultGraphData; lit: number | null; born: number; shown: number }) {
  return (
    <>
      <span className="text-label tabular-nums text-muted-foreground">
        {lit !== null
          ? `${lit.toLocaleString()} lit`
          : `${born === shown ? '' : `${born.toLocaleString()} of `}${formatTabCountBlock(shown, 'file')}, ${formatTabCountBlock(data.links.length, 'link')}`}
      </span>
      {data.sessionsUnread && <span className="text-label text-muted-foreground">The AI sessions could not be read, so no note is marked as theirs.</span>}
    </>
  )
}

// 3) Orchestrator component
export default function VaultGraphOrch() {
  // 4) State and data hooks
  const [data, setData] = useState<VaultGraphData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  // The folders ticked in the menu: only they are shown. None ticked = everything.
  const [focusedProjects, setFocusedProjects] = useState<ReadonlySet<string>>(new Set())
  const { scrubMs, playing, toEnd, stop, handleTogglePlay, handleScrub } = useVaultGraphReplayBlock(data)
  const { emphasis, cardSelection, unabsorbedLens, zoomReq, notice, deselectNonce, handleCardSelection, handleCardSelectChain, handleClearCardSelection, toggleUnabsorbed, dropCardLens } = useVaultGraphLensBlock(data)
  // On a phone the card would lie over the whole graph, so there it opens from its pill.
  const [cardOpen, setCardOpen] = useState(() => window.innerWidth >= 768)
  const { hostRef, isDark } = useDarkModeClassBlock<HTMLDivElement>()
  const { openFile } = useMarkdownViewer()
  const navigate = useNavigate()
  const ground = usePageGroundBlock('bg-sheet')

  // 5) Derived data/selectors
  const empty = data?.nodes.length === 0
  const { hiddenProjects, projectColors, projectCounts, visibleBirths, bornCount, unabsorbedCount, emphasisCount } = useGraphCounts({ data, focusedProjects, isDark, emphasis, scrubMs })

  // 6) Side effects
  const fetchData = useCallback((force: boolean) => {
    setLoading(true)
    setError(null)
    loadVaultGraph({ force })
      .then(result => {
        setData(result)
        toEnd()
        setLoading(false)
      })
      .catch(err => {
        setError(err instanceof Error ? err.message : 'Your notes could not be read for the graph.')
        setLoading(false)
      })
  }, [toEnd])

  useEffect(() => {
    fetchData(false)
  }, [fetchData])

  // Rebuild on the top-chrome universal refresh instead of a dedicated button. Hidden (kept
  // behind another place), it waits until the graph is shown again, and then does what a visit
  // did before places were kept.
  const refreshWhenShownRef = useRef(false)
  // Kept mounted behind other places: a replay stops when you leave.
  const routeActiveRef = useRouteActivityListenerBlock(active => {
    if (!active) { stop(); return }
    // The first note may have been written since: an empty graph is read again, not taken from the cache.
    if (empty) { refreshWhenShownRef.current = false; fetchData(true); return }
    if (refreshWhenShownRef.current) {
      // As a fresh visit would: the cached graph while it is fresh, else read again. The same
      // graph back keeps the drawn one (no new layout); no spinner either way.
      refreshWhenShownRef.current = false
      void loadVaultGraph({ force: false }).then(result => setData(prev => (prev === result ? prev : result))).catch(() => { /* keep the graph shown */ })
    }
  })
  useEffect(() => addGlobalSyncRefreshListenerBlock(() => {
    if (routeActiveRef.current) fetchData(true)
    else refreshWhenShownRef.current = true
  }), [fetchData, routeActiveRef])

  // 7) Action handlers
  // Only modifier clicks reach here (plain clicks select in-canvas): ⌘ opens the
  // note in the shared markdown side panel, ⌥ jumps to it in the explorer.
  const handleNodeClick = useCallback(
    (node: VaultGraphNode, event: MouseEvent) => {
      if (event.metaKey) {
        openFile(node.id)
      } else if (event.altKey) {
        navigate(`/thinking-space?file=${encodeURIComponent(node.id)}`)
      }
    },
    [openFile, navigate],
  )

  const handleRefresh = useCallback(() => {
    fetchData(true)
  }, [fetchData])

  // 8) Render helpers
  // The AI-activity card, docked to the canvas's right edge as a fixed panel
  // (fills the docked column's height with its own scroll). Same chrome as
  // home's FloatingPanel (rounded 14 / border / shadow / solid bg / padding);
  // the header pill toggles it off.
  const activityCard = (
    <div className="h-full w-full overflow-y-auto overflow-x-hidden rounded-panel border border-border bg-card p-5 shadow-xl">
      <Suspense
        fallback={<LoadingStateBlock bare rows={6} label="Reading the AI activity" />}
      >
        <AiActivityPanelBlock
          onSelectionChange={handleCardSelection}
          onSelectChain={handleCardSelectChain}
          initialDrillToday={false}
          deselectNonce={deselectNonce}
        />
      </Suspense>
    </div>
  )

  // 9) Return JSX
  return (
    <div ref={hostRef} data-ltm-corner-paper="page" className={cn('flex h-full min-h-0 flex-col', ground)}>
      {/* One line: the folders' names and colours are on the graph itself */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border px-4 py-2">
        <h1 className="text-reading leading-5 font-semibold">{VAULT_GRAPH_NAV_ITEM.label}</h1>
        {data && !empty && <GraphCount data={data} lit={emphasisCount} born={bornCount} shown={visibleBirths.length} />}
        {!empty && <div className="ml-auto flex min-w-0 flex-wrap items-center gap-1.5 large-text:gap-y-4">
          {cardSelection && (
            <ChipBlock
              on
              className="max-w-[22rem]"
              onClick={handleClearCardSelection}
              onRemove={handleClearCardSelection}
              removeLabel="Show every note again"
              title={
                cardSelection.approximate
                  ? 'Approximate — no file-edit provenance for this selection, lit by time window'
                  : 'Notes these AI sessions edited (exact, from file-edit provenance)'
              }
            >
              {cardSelection.kind === 'session' ? 'Session' : 'Day'} · {cardSelection.label}{cardSelection.approximate && ' ~approx'}
            </ChipBlock>
          )}
          {data && data.projects.length > 1 && (
            <VaultGraphFolderMenuBlock folders={data.projects} counts={projectCounts} colors={projectColors} ticked={focusedProjects} onTick={setFocusedProjects} />
          )}
          {(unabsorbedCount > 0 || unabsorbedLens) && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              on={unabsorbedLens}
              onClick={toggleUnabsorbed}
              title="Notes AI built that no human edit has touched since"
            >
              <Flame />
              Unabsorbed
              <span className="tabular-nums text-muted-foreground">{unabsorbedCount.toLocaleString()}</span>
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            on={cardOpen}
            onClick={() =>
              setCardOpen(prev => {
                // Closing the control retires the lens it produced.
                if (prev) dropCardLens()
                return !prev
              })
            }
            title="Drive the graph from the AI-activity card — pick a day to light its notes, click a session to zoom to the notes it touched"
          >
            <Activity />
            AI activity
          </Button>
        </div>}
      </div>

      {/* Graph canvas; the AI-activity control card docks to the canvas's
          right edge as a fixed panel, and the graph is inset to its left so
          the two never overlap. */}
      <div className="relative min-h-0 flex-1">
        {/* Toast for a session/day click that mapped to no graph notes. */}
        {notice && (
          <div className="pointer-events-none absolute left-1/2 top-3 z-10 -translate-x-1/2">
            <div className="flex items-center gap-2 rounded-panel border border-border bg-card px-3 py-1.5 text-label leading-4 text-muted-foreground shadow-md">
              <Info className="h-3.5 w-3.5 shrink-0 text-muted-foreground/80" aria-hidden="true" />
              {notice}
            </div>
          </div>
        )}
        {loading && !data && (
          <div className="absolute inset-0 flex"><LoadingStateBlock shape="pane" label="Reading your notes" /></div>
        )}
        {error && (
          <div className="absolute inset-0 flex"><ErrorStateBlock fill title="The graph could not be drawn" description={error} onRetry={handleRefresh} /></div>
        )}
        {empty && !error && (
          <EmptyStateBlock
            fill
            icon={APP_ICONS.graph}
            title="No notes yet"
            description="Each note becomes a dot, joined to the ones it links to."
            action={{ label: 'New note', onClick: () => navigate('/new-thought') }}
          />
        )}
        {data && !empty && !error && (
          <VaultGraphCanvasBlock
            data={data}
            scrubMs={scrubMs}
            hiddenProjects={hiddenProjects}
            projectColors={projectColors}
            isDark={isDark}
            playing={playing}
            emphasis={emphasis}
            zoomTo={zoomReq}
            sidePanel={cardOpen ? activityCard : null}
            onNodeClick={handleNodeClick}
            onBackgroundClick={handleClearCardSelection}
          />
        )}
      </div>

      {/* Growth timeline scrubber */}
      {data && !empty && !error && (
        // iPhone: the dock floats over the bottom of the page, so the scrubber sits above it.
        <div className="border-t border-border px-4 py-2 [html[data-ltm-ios-phone=true]_&]:pb-[calc(var(--ltm-safe-bottom,0px)+4.5rem)]">
          <VaultGraphTimelineBlock
            minMs={data.minBirthMs}
            maxMs={data.maxBirthMs}
            birthsMs={visibleBirths}
            scrubMs={scrubMs}
            playing={playing}
            onScrub={handleScrub}
            onTogglePlay={handleTogglePlay}
          />
        </div>
      )}
    </div>
  )
}
