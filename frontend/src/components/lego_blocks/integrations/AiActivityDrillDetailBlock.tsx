import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { UseAiActivityResult } from '@/components/lego_blocks/hooks/shared/useAiActivityBlock'
import type { useAiActivityDrillBlock } from '@/components/lego_blocks/hooks/shared/useAiActivityDrillBlock'
import AiActivityDayTableBlock from '@/components/lego_blocks/integrations/AiActivityDayTableBlock'
import AiActivityDayTimelineBlock from '@/components/lego_blocks/units/AiActivityDayTimelineBlock'
import AiActivityDrillProjectTotalsBlock from '@/components/lego_blocks/units/AiActivityDrillProjectTotalsBlock'
import { cn } from '@/lib/utils'
import { fmtDurationMsBlock, mergedDurationMsBlock } from '@/services/lego_blocks/units/aiActivityStatsBlock'
import { appLocaleBlock } from '@/services/lego_blocks/units/regionFormatBlock'
import { formatTabCountBlock } from '@/services/lego_blocks/units/tabFormatBlock'

/** What was done in the days picked: the timeline of a day, the time of each project, and the table of sittings. */
export default function AiActivityDrillDetailBlock({ activity, drill, withTimeline, stripRange, activeProject, onSelectProject, onPage, phonePage, enableGraphPeek, manualSessionsEnabled, knownProjects }: {
  activity: UseAiActivityResult
  drill: ReturnType<typeof useAiActivityDrillBlock>
  /** Below the heatmap only: the timeline is of one day. */
  withTimeline: boolean
  /** The days above stand in a strip, with the date as their heading. */
  stripRange: boolean
  activeProject: string | null
  onSelectProject: (project: string | null) => void
  onPage: boolean
  phonePage: boolean
  enableGraphPeek: boolean
  /** Undefined: sessions are not logged by hand here. False: they are, and Settings has it off. */
  manualSessionsEnabled: boolean | undefined
  knownProjects: string[]
}) {
  const { chains, date, holds } = drill
  const summary = useMemo(() => {
    if (chains.length === 0) return undefined
    const msgs = chains.reduce((n, c) => n + c.msgCount, 0)
    const sessions = chains.reduce((n, c) => n + c.sessions.length, 0)
    // Your time and the agents' are reported side by side, never as one
    // figure: they measure different things.
    const durLabel =
      activity.actorView === 'both'
        ? `you ${fmtDurationMsBlock(mergedDurationMsBlock(chains.filter(c => c.actor !== 'agent')))} · agents ${fmtDurationMsBlock(mergedDurationMsBlock(chains.filter(c => c.actor === 'agent')))}`
        : fmtDurationMsBlock(mergedDurationMsBlock(chains))
    const touches = activity.touchIsos.filter(t => holds(t)).length
    const base = `${phonePage ? `${chains.length} ${chains.length === 1 ? 'piece' : 'pieces'} of work` : formatTabCountBlock(chains.length, 'chain')} · ${formatTabCountBlock(sessions, 'session')} · ${formatTabCountBlock(msgs, 'message')} · ${durLabel}${touches > 0 ? ` · ${touches} touch${touches === 1 ? '' : 'es'}` : ''}`
    // With a project filter active, append how much of the selection's
    // wall-clock time belongs to that project.
    if (activeProject) {
      const projChains = chains.filter(c => c.project === activeProject)
      const projDur = fmtDurationMsBlock(mergedDurationMsBlock(projChains))
      return `${base} — ${activeProject}: ${projDur}`
    }
    return base
  }, [chains, activeProject, activity.actorView, activity.touchIsos, holds, phonePage])

  return (
    <div
      className={cn(
        // A strip has air and no line; the grid's tighter step has a line. Not
        // both. (~32px of air was tried on 2026-10-08 and read as busy.) The
        // top margin makes the gap from the line of numbers to the timeline the
        // same as the one from the date to the days above it, about 59px: change
        // one, and measure the other again.
        stripRange ? 'mt-10 space-y-12 pt-[11px]' : 'mt-4 space-y-5 border-t border-border/30 pt-3',
      )}
    >
      {/* Timeline and the per-project totals under it are one unit: the
          totals row names the colors in the bars above it, so it reads as
          that chart's legend and has to sit close to it. The wide gap belongs
          between this pair and the table, not inside it. */}
      <div className={stripRange ? 'space-y-3' : 'space-y-5'}>
        {withTimeline && date && chains.length > 0 && (
          <AiActivityDayTimelineBlock
            dateIso={date}
            chains={chains}
            touchIsos={activity.touchIsos}
            highlightProject={activeProject}
            fitActive={phonePage}
          />
        )}
        {/* Per-project time totals for the drill — the compact, at-a-glance
            replacement for the AI range summary. The table below is the
            granular session breakdown; clicking a project filters to it. */}
        {chains.length > 0 && (
          // Pulled out by the 4px each legend entry pads itself with, so its
          // first dot sits under the timeline's first gridline and the total
          // ends under its last.
          <div className="-mx-1" data-activity-names="">
            <AiActivityDrillProjectTotalsBlock
              chains={chains}
              activeProject={activeProject}
              onSelectProject={onSelectProject}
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
      <TableScroll>
        <AiActivityDayTableBlock
          title={drill.title}
          stacked={phonePage}
          // Under the strip the date heading already says "8th Oct", so the
          // table's own line adds the one thing that heading leaves out —
          // the weekday — instead of repeating the date. A range keeps its
          // full title; nothing above spells a range out.
          heading={
            withTimeline && stripRange && date
              ? new Date(date + 'T00:00:00').toLocaleDateString(appLocaleBlock(), {
                  weekday: 'long',
                })
              : undefined
          }
          chains={chains}
          anchorDateIso={date}
          loading={activity.loading}
          summary={summary}
          highlightProject={activeProject}
          onReadingEdited={activity.refresh}
          onSelectChain={drill.selectChain}
          selectedChainKey={drill.selectedChainKey}
          enableGraphPeek={enableGraphPeek}
          manualSessionsEnabled={manualSessionsEnabled}
          knownProjects={knownProjects}
          onManualChanged={activity.refresh}
        />
      </TableScroll>
      </div>
    </div>
  )
}

// Very high cap — practically "grow with the content" for normal usage. The
// card is intended to expand and push the canvas world; internal scroll is
// only the safety valve for pathological "select all + full year" drills.
const TABLE_MAX_HEIGHT = 3200

function TableScroll({ children }: { children: ReactNode }) {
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
        maxHeight: TABLE_MAX_HEIGHT,
        overflowY: 'auto',
      }}
    >
      {children}
    </div>
  )
}
