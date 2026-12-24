import { ProjectColorNameBlock } from '@/components/lego_blocks/units/ui/ProjectColorMarkBlock'
import { formatTabDaySpokenBlock, formatTabHourBlock, formatTabTimeBlock } from '@/services/lego_blocks/units/tabFormatBlock'
import { appLocaleBlock } from '@/services/lego_blocks/units/regionFormatBlock'
import { useLayoutEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react'
import type { ActivityChain } from '@/services/lego_blocks/units/aiActivityParserBlock'
import {
  type TimeOfDaySegmentBlock,
  packTimeOfDayRowBlock,
  segmentMinutesBlock,
  timeOfDaySegmentsBlock,
  timeOfDayTotalsBlock,
} from '@/services/lego_blocks/units/aiActivityTimeOfDayBlock'
import { fmtDurationMsBlock } from '@/services/lego_blocks/units/aiActivityStatsBlock'
import {
  CHART_GUTTER_PX,
  LEGEND_TOP_PROJECTS,
  getProjectColor,
} from '@/components/lego_blocks/units/aiActivityColorsBlock'
import { projectLabelBlock } from '@/services/lego_blocks/units/projectRegistryBlock'
import {
  projectKindLabelBlock,
  projectKindStrokeBlock,
  type ProjectKindBlock,
} from '@/services/lego_blocks/units/projectKindBlock'
import { useDarkModeClassBlock } from '@/components/lego_blocks/hooks/shared/useDarkModeClassBlock'
import { cn } from '@/lib/utils'
import { MONTH_SHORT_BLOCK, humanDurationBlock } from '@/services/lego_blocks/units/localDateBlock'
import { chartPartsBlock } from '@/services/lego_blocks/units/chartPaletteBlock'
import { SELECTED_ITEM_CLASS_BLOCK } from '@/components/lego_blocks/units/ui/selectedStyleBlock'

// The Trend section's default view: one row per day, sessions placed on the
// clock (12a → 12a). The same language as the day card's single-day timeline
// strip above, stacked for the range — the top shows today in detail, this
// shows the week's pattern. Click a row to drill into that day.
//
// Overlapping sessions split the row into two lanes, each solid: drawn
// translucent on top of each other, two project colours mixed into a third that
// belonged to nobody. Same-project blocks a few minutes apart are fused first.

const DAY_MIN = 24 * 60
/** More days than this scroll inside the chart instead of growing it. */
const SCROLL_AFTER_DAYS = 31
/** The scrolling list's height (max-h-[28rem]), the gap between rows (space-y-1.5), and
 *  how many rows past each edge stay drawn. */
const SCROLL_VIEW_PX = 448
const ROW_GAP_PX = 6
const ROW_OVERSCAN = 40

const HOUR_TICKS = [0, 3, 6, 9, 12, 15, 18, 21, 24]
/** Faint guides at the user's day markers (hours, fractional for :15 etc.).
 *  Fixed for now; the natural home is the thinking-window setting. */
const GUIDE_HOURS = [8.5, 12, 14.25, 18, 21, 23]

/** Row label: just the day (`10`). The month only appears on the 1st of a
 *  month when the range crosses one, so a 30-day view still says where it turned. */
function fmtRowDay(day: string, crossesMonth: boolean): string {
  const [, m, d] = day.split('-').map(Number)
  return crossesMonth && d === 1 ? `${MONTH_SHORT_BLOCK[m - 1]} ${d}` : String(d)
}

/** Row-end totals, rounded so the column reads at a glance: half hours from an
 *  hour up (`8h 30m`), five minutes below (`45m`). Exact value is on hover. */
function fmtApproxMin(min: number): string {
  if (min < 60) return `${Math.max(5, Math.round(min / 5) * 5)}m`
  return humanDurationBlock(Math.round(min / 30) * 30 * 60_000)
}

function fmtWeekday(day: string): string {
  return new Date(`${day}T12:00:00`).toLocaleDateString(appLocaleBlock(), { weekday: 'short', month: 'short', day: 'numeric' })
}

interface Props {
  /** Local dates in range (`YYYY-MM-DD`), any order. */
  days: string[]
  chains: ActivityChain[]
  filterProject?: string | null
  colorBy: 'project' | 'kind'
  kindByProject: Record<string, ProjectKindBlock>
  selectedDate?: string | null
  onSelectDate?: (date: string | null) => void
}

interface Hover {
  x: number
  y: number
  width: number
  day: string
  seg: TimeOfDaySegmentBlock | null
}

const fmtMin = (min: number) => fmtDurationMsBlock(min * 60_000)

/** What a block is counted as and wears: its project, or the kind of work that project is. */
function chartColours({ colorBy, kindByProject, isDark }: Pick<Props, 'colorBy' | 'kindByProject'> & { isDark: boolean }) {
  // Fixed kind colours, the same ones the day strip's rings wear.
  const kindStroke = (kind: ProjectKindBlock) => projectKindStrokeBlock(kind || 'other', isDark)
  const keyOf = (project: string) => (colorBy === 'kind' ? kindByProject[project] || 'other' : project)
  const colorForKey = (key: string) =>
    colorBy === 'kind' ? kindStroke(key as ProjectKindBlock) : getProjectColor(key, isDark).stroke
  // Blocks use the pastel fill Plan usage and the day strip use; the saturated
  // stroke stays for legend dots and hover text, where it has to read as type.
  const fillFor = (project: string) => {
    if (colorBy === 'kind') {
      // Same pastel weight as the project fills in Plan usage and the day strip.
      const stroke = kindStroke(kindByProject[project] || 'other')
      return stroke.replace(/^rgb\((.*)\)$/, 'rgba($1,0.35)')
    }
    return getProjectColor(project, isDark).fill
  }
  const labelForKey = (key: string) =>
    colorBy === 'kind' ? projectKindLabelBlock(key as ProjectKindBlock) : projectLabelBlock(key)
  return { keyOf, colorForKey, fillFor, labelForKey }
}

/** One session's block. `focus` is the one under the pointer, on any day. */
function Segment({ seg, fill, focus, isFocusDay, onMouseMove }: {
  seg: TimeOfDaySegmentBlock
  fill: string
  focus: TimeOfDaySegmentBlock | null
  isFocusDay: boolean
  onMouseMove: (event: ReactMouseEvent) => void
}) {
  const tick = segmentMinutesBlock(seg) < 1
  // Hovering a block lifts it and spotlights its project on
  // every day, so the project's pattern across the range shows.
  const isFocused = focus != null && isFocusDay && focus.startIso === seg.startIso
  const sameProject = focus != null && focus.project === seg.project
  return (
    <span
      onMouseMove={onMouseMove}
      className="absolute inset-y-0 rounded-[2px] transition-[transform,opacity,box-shadow] duration-150 motion-reduce:transition-none"
      style={{
        left: `${(seg.startMin / DAY_MIN) * 100}%`,
        width: tick ? 2 : `max(3px, ${((seg.endMin - seg.startMin) / DAY_MIN) * 100}%)`,
        background: fill,
        opacity: focus && !sameProject ? 0.3 : tick ? 0.7 : 1,
        transform: isFocused ? 'translateY(-3px)' : undefined,
        boxShadow: isFocused ? '0 3px 8px rgba(15,23,42,0.18)' : undefined,
        zIndex: isFocused ? 2 : sameProject ? 1 : undefined,
      }}
    />
  )
}

/** The times of the block under the pointer. `color` is its kind's; null where the project's own names it. */
function SegmentTimes({ seg, color }: { seg: TimeOfDaySegmentBlock; color: string | null }) {
  // Start and end just outside the block's edges, centred on the row —
  // inside, a narrow block had no room and the two collided.
  const hasSpan = segmentMinutesBlock(seg) >= 1
  const label = (min: number, iso: string, edge: 'start' | 'end') => (
    <span
      className="pointer-events-none absolute z-10 whitespace-nowrap rounded-sm bg-background/90 px-1 text-micro tabular-nums leading-[12px]"
      style={{
        top: '50%',
        left: `${(min / DAY_MIN) * 100}%`,
        transform:
          edge === 'start'
            ? 'translate(calc(-100% - 4px), calc(-50% - 3px))'
            : 'translate(4px, calc(-50% - 3px))',
        // Same colour as the block (project or kind), so a green
        // kind block never wears a pink project label.
        color: color ?? undefined,
      }}
    >
      {color !== null ? formatTabTimeBlock(iso, true) : <ProjectColorNameBlock project={seg.project}>{formatTabTimeBlock(iso, true)}</ProjectColorNameBlock>}
    </span>
  )
  return (
    <>
      {label(seg.startMin, seg.startIso, 'start')}
      {hasSpan && label(seg.endMin, seg.endIso, 'end')}
    </>
  )
}

function HourAxis({ color }: { color: string }) {
  return (
    <div className="mt-1.5 flex items-center gap-3">
      <span className="w-12 shrink-0" />
      <span className="relative h-3 flex-1">
        {HOUR_TICKS.map(h => (
          <span
            key={h}
            className="absolute -translate-x-1/2 text-micro tabular-nums"
            style={{ left: `${(h / 24) * 100}%`, color }}
          >
            {formatTabHourBlock(h)}
          </span>
        ))}
      </span>
      {/* Matches the row ends: same gap and width as the totals column. */}
      <span className="ml-2 w-14 shrink-0" />
    </div>
  )
}

function HoverCard({ hover, segments, dayMin, colorBy, colours: { keyOf, colorForKey, labelForKey } }: {
  hover: Hover
  /** The day's, and its minutes in all. */
  segments: TimeOfDaySegmentBlock[]
  dayMin: number
  colorBy: Props['colorBy']
  colours: ReturnType<typeof chartColours>
}) {
  const breakdown = [...timeOfDayTotalsBlock(new Map([[hover.day, segments]]), keyOf).byKey.entries()]
    .filter(([, min]) => min >= 1)
    .sort((a, b) => b[1] - a[1])
  return (
    <div
      className="ltm-popover pointer-events-none absolute z-20 w-64 rounded-lg px-3 py-2 text-label leading-4"
      style={{
        top: hover.y + 14,
        // Flip to the left of the cursor in the right third, so it never runs off the card.
        left: hover.x > hover.width * 0.66 ? hover.x - 256 - 8 : hover.x + 8,
      }}
    >
      <div className="flex items-baseline gap-3 text-foreground/70">
        <span>{fmtWeekday(hover.day)}</span>
        <span className="ml-auto tabular-nums text-foreground/85">
          {fmtMin(dayMin)}
        </span>
      </div>
      {hover.seg && (
        <div className="mt-1.5 border-b border-border/50 pb-1.5">
          <div className="leading-snug text-foreground">{hover.seg.topic}</div>
          <div className="mt-0.5 tabular-nums text-muted-foreground">
            {formatTabTimeBlock(hover.seg.startIso)}
            {segmentMinutesBlock(hover.seg) >= 1
              ? `–${formatTabTimeBlock(hover.seg.endIso)} · ${fmtMin(segmentMinutesBlock(hover.seg))}`
              : ' · no end time recorded'}
          </div>
        </div>
      )}
      <div className="mt-1 space-y-0.5">
        {breakdown.map(([key, min]) => {
          const stroke = colorForKey(key)
          const active = hover.seg && keyOf(hover.seg.project) === key
          return (
            <div key={key} className="flex items-baseline gap-2">
              <span className="h-2 w-2 rounded-full" style={{ background: stroke }} />
              <span className={active ? 'font-medium text-foreground' : 'text-foreground/80'}>{labelForKey(key)}</span>
              {colorBy === 'kind'
                ? <span className="ml-auto tabular-nums" style={{ color: stroke }}>{fmtMin(min)}</span>
                : <ProjectColorNameBlock project={key} className="ml-auto tabular-nums">{fmtMin(min)}</ProjectColorNameBlock>}
            </div>
          )
        })}
      </div>
    </div>
  )
}

export default function AiActivityTimeOfDayChartBlock({
  days,
  chains,
  filterProject,
  colorBy,
  kindByProject,
  selectedDate,
  onSelectDate,
}: Props) {
  const { hostRef, isDark } = useDarkModeClassBlock()
  const chart = chartPartsBlock(isDark)
  const sortedDays = useMemo(() => [...days].sort(), [days])
  const segmentsByDay = useMemo(
    () => timeOfDaySegmentsBlock(sortedDays, chains.flatMap(c => c.sessions), filterProject),
    [sortedDays, chains, filterProject],
  )

  // One row per day, one bar thickness. Lanes were tried (2026-10-16): halved
  // they read as hairlines, stacked they broke the one-row-per-day rhythm.
  // Overlaps are drawn solid instead, longest first so a short session inside a
  // long one stays on top and visible.
  // Long ranges compress: a 90-day view is a texture, not 90 readable rows.
  const rowH = sortedDays.length <= 14 ? 14 : sortedDays.length <= 31 ? 9 : 5
  const showEveryLabel = sortedDays.length <= 31
  // Past a month the rows scroll inside a fixed height instead of growing the
  // card without end (a year was ~4,000px tall). It opens at the newest day.
  const scrolls = sortedDays.length > SCROLL_AFTER_DAYS
  const rowsRef = useRef<HTMLDivElement>(null)
  const newestDay = sortedDays[sortedDays.length - 1]
  useLayoutEffect(() => {
    const rows = rowsRef.current
    if (!scrolls || !rows) return
    rows.scrollTop = rows.scrollHeight
    setScrollTop(rows.scrollTop)
  }, [scrolls, sortedDays.length, newestDay])
  // A long range draws only the rows in view (and a screen either side): a year
  // was ~3,000 rows' worth of spans, all redrawn on every hover move, and heavy
  // to carry when Home's canvas pans or zooms.
  const pitch = rowH + ROW_GAP_PX
  const [scrollTop, setScrollTop] = useState(0)
  const visibleRows = useMemo(() => {
    const all = sortedDays.map((_, i) => i)
    if (!scrolls) return all
    const first = Math.max(0, Math.floor(scrollTop / pitch) - ROW_OVERSCAN)
    const last = Math.min(sortedDays.length, Math.ceil((scrollTop + SCROLL_VIEW_PX) / pitch) + ROW_OVERSCAN)
    return all.slice(first, last)
  }, [sortedDays, scrolls, scrollTop, pitch])
  // Packed once per data change, not on every hover move.
  const drawnByDay = useMemo(() => {
    const out = new Map<string, TimeOfDaySegmentBlock[]>()
    for (const day of sortedDays) {
      out.set(day, [...packTimeOfDayRowBlock(segmentsByDay.get(day) ?? []).items].sort(
        (a, b) => b.endMin - b.startMin - (a.endMin - a.startMin),
      ))
    }
    return out
  }, [sortedDays, segmentsByDay])
  const crossesMonth =
    sortedDays.length > 0 && sortedDays[0].slice(0, 7) !== sortedDays[sortedDays.length - 1].slice(0, 7)

  const colours = useMemo(() => chartColours({ colorBy, kindByProject, isDark }), [colorBy, kindByProject, isDark])
  const { keyOf, colorForKey, labelForKey } = colours

  const totals = useMemo(
    () => timeOfDayTotalsBlock(segmentsByDay, keyOf),
    [segmentsByDay, keyOf],
  )
  // Legend = what each colour took across the visible days, biggest first.
  // Every kind (there are few); by project only the top few, then "+N more" —
  // the full list was a wall of names repeating the card's project list.
  const legendAll = useMemo(
    () =>
      [...totals.byKey.entries()]
        .filter(([, min]) => min >= 1)
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])),
    [totals],
  )
  const legend = colorBy === 'kind' ? legendAll : legendAll.slice(0, LEGEND_TOP_PROJECTS)
  const legendMore = legendAll.length - legend.length

  // Hover card — the same card Plan usage shows (date + total, then a row per
  // project or kind in its colour). Hovering a block adds that session on top.
  // Replaces native `title` tooltips: slow, unstyled, one line.
  const [hover, setHover] = useState<Hover | null>(null)
  const hoverAt = (e: ReactMouseEvent) => {
    const rect = hostRef.current?.getBoundingClientRect()
    return rect ? { x: e.clientX - rect.left, y: e.clientY - rect.top, width: rect.width } : null
  }

  return (
    <div
      ref={hostRef}
      className="relative select-none"
      onMouseLeave={() => setHover(null)}
    >
      <div
        ref={rowsRef}
        className={cn(scrolls ? 'relative max-h-[28rem] overflow-y-auto overscroll-contain' : 'space-y-1.5')}
        // Home's canvas pans on the wheel; this list scrolls itself.
        data-canvas-own-scroll={scrolls ? '' : undefined}
        onScroll={scrolls ? e => { setHover(null); setScrollTop(e.currentTarget.scrollTop) } : undefined}
      >
        {scrolls && <div aria-hidden style={{ height: sortedDays.length * pitch - ROW_GAP_PX }} />}
        {visibleRows.map(i => {
          const day = sortedDays[i]
          const drawn = drawnByDay.get(day) ?? []
          const selected = selectedDate === day
          const isMonday = new Date(`${day}T12:00:00`).getDay() === 1
          const dayMin = totals.byDay.get(day) ?? 0
          return (
            <button
              key={day}
              type="button"
              aria-pressed={selected} aria-label={`${formatTabDaySpokenBlock(day)}: ${dayMin >= 1 ? fmtMin(dayMin) : 'nothing'}`} onClick={() => onSelectDate?.(selected ? null : day)}
              onMouseMove={e => {
                const at = hoverAt(e)
                if (at && dayMin >= 1) setHover({ ...at, day, seg: null })
                else setHover(null)
              }}
              className={cn(
                'group flex w-full items-center gap-3 rounded-sm text-left',
                scrolls && 'absolute inset-x-0',
                // A week's rows are as far apart as a finger needs; a longer range stays a chart, its days picked above it.
                sortedDays.length <= 7 && '[@media(pointer:coarse)]:min-h-11',
                selected && SELECTED_ITEM_CLASS_BLOCK,
              )}
              style={scrolls ? { top: i * pitch } : undefined}
            >
              <span
                className={cn(
                  'w-12 shrink-0 text-right text-micro tabular-nums',
                  selected && 'font-medium text-foreground',
                )}
                style={selected ? undefined : { color: chart.axis }}
              >
                {showEveryLabel || isMonday || i === 0 ? fmtRowDay(day, crossesMonth) : ''}
              </span>
              <span className="relative flex-1" style={{ height: rowH }}>
                {GUIDE_HOURS.map(h => (
                  <span
                    key={h}
                    aria-hidden
                    className="absolute inset-y-0 w-px bg-foreground/[0.05]"
                    style={{ left: `${(h / 24) * 100}%` }}
                  />
                ))}
                {drawn.map((seg, j) => (
                  <Segment
                    key={`${seg.startIso}-${j}`}
                    seg={seg}
                    fill={colours.fillFor(seg.project)}
                    focus={hover?.seg ?? null}
                    isFocusDay={hover?.day === day}
                    onMouseMove={e => {
                      e.stopPropagation()
                      const at = hoverAt(e)
                      if (at) setHover({ ...at, day, seg })
                    }}
                  />
                ))}
                {hover?.seg && hover.day === day && <SegmentTimes seg={hover.seg} color={colorBy === 'kind' ? colorForKey(keyOf(hover.seg.project)) : null} />}
              </span>
              {/* Left-aligned: the total reads as the end of its row, next to the plot,
                  not as a column pinned to the card edge. */}
              <span className="ml-2 w-14 shrink-0 text-left text-micro tabular-nums" style={{ color: chart.axis }}>
                {dayMin >= 1 ? fmtApproxMin(dayMin) : ''}
              </span>
            </button>
          )
        })}
      </div>

      <HourAxis color={chart.axis} />

      {legend.length > 0 && (
        <div data-activity-names={colorBy === 'project' ? '' : undefined} className="mt-4 flex flex-wrap gap-x-5 gap-y-1.5 text-caption"
          style={{ paddingLeft: CHART_GUTTER_PX }}>
          {legend.map(([key, min]) => (
            <span key={key} className="inline-flex items-baseline gap-1.5">
              <span className="h-1.5 w-1.5 shrink-0 self-center rounded-full" style={{ background: colorForKey(key) }} />
              <span className="text-muted-foreground">{labelForKey(key)}</span>
              <span className="tabular-nums text-foreground/80">{fmtMin(min)}</span>
            </span>
          ))}
          {legendMore > 0 && <span className="text-muted-foreground">+{legendMore} more</span>}
        </div>
      )}
      {hover && <HoverCard hover={hover} segments={segmentsByDay.get(hover.day) ?? []} dayMin={totals.byDay.get(hover.day) ?? 0} colorBy={colorBy} colours={colours} />}
    </div>
  )
}
