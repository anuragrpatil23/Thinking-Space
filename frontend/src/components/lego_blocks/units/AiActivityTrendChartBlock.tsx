import { useActivityChartLookBlock } from '@/components/lego_blocks/hooks/shared/useActivityChartLookBlock'
import { ProjectColorNameBlock } from '@/components/lego_blocks/units/ui/ProjectColorMarkBlock'
import { appLocaleBlock } from '@/services/lego_blocks/units/regionFormatBlock'
import { memo, useMemo, useEffect, useState } from 'react'
import { wakingDayBlock } from '@/services/lego_blocks/units/wakingDayBlock'
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type {
  ActivityDay,
  ActivityProject,
} from '@/components/lego_blocks/hooks/shared/useAiActivityBlock'
import type { ActivityChain } from '@/services/lego_blocks/units/aiActivityParserBlock'
import {
  fmtDurationMsBlock,
  mergedDurationMsBlock,
} from '@/services/lego_blocks/units/aiActivityStatsBlock'
import ChartAsTableBlock from '@/components/lego_blocks/units/ChartAsTableBlock'
import { getProjectColor } from '@/components/lego_blocks/units/aiActivityColorsBlock'
import { projectLabelBlock } from '@/services/lego_blocks/units/projectRegistryBlock'
import {
  AI_ACTIVITY_REST_DAYS_EVENT,
  getAiActivityRestDays,
} from '@/services/lego_blocks/units/storageKeyBlock'
import { isoDayLocalBlock } from '@/services/lego_blocks/units/localDateBlock'
import { useRouteActivityListenerBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'
import { chartPartsBlock } from '@/services/lego_blocks/units/chartPaletteBlock'

interface AiActivityTrendChartBlockProps {
  days: ActivityDay[]
  /** Chains in range — the duration source (days only carry msg counts). */
  chains: ActivityChain[]
  projects: ActivityProject[]
  /** Today's local day; picks the month whose rest days are marked. */
  todayIso: string
  /** When set, only that project's series is plotted (solo view). */
  filterProject?: string | null
  /** Hide noise buckets ([auto-commit], [telegram]). */
  hideNoise?: boolean
  /** Currently selected day — for visual selection state if we want it later. */
  selectedDate?: string | null
  /** Click on a data point selects/unselects that day. Mirrors the heatmap. */
  onSelectDate?: (date: string | null) => void
  /** Render the per-day total duration as a small pill above each peak. */
  showSessionCounts?: boolean
}

const HOUR_MS = 3_600_000

function formatTickDate(iso: string): string {
  const d = new Date(iso + 'T00:00:00')
  return d.toLocaleDateString(appLocaleBlock(), { month: 'short', day: 'numeric' })
}

function formatTooltipDate(iso: string): string {
  const d = new Date(iso + 'T00:00:00')
  return d.toLocaleDateString(appLocaleBlock(), { weekday: 'short', month: 'short', day: 'numeric' })
}

/** The highest day, with some air above it. */
function topOfScale(rows: ReadonlyArray<Record<string, unknown>>, projects: ReadonlyArray<{ name: string }>): number {
  const highest = Math.max(0, ...rows.map(row => projects.reduce((sum, { name }) => sum + ((row[name] as number) ?? 0), 0)))
  return Math.max(1, Math.ceil(highest * 1.15))
}

/** The hours of each day in words, the longest first. */
const TrendInWordsBlock = memo(function TrendInWordsBlock({ days, projects, msByDay }: {
  days: ReadonlyArray<{ date: string }>
  projects: ReadonlyArray<{ name: string }>
  msByDay: ReadonlyMap<string, ReadonlyMap<string, number>>
}) {
  const rows = days.map(({ date }) => {
    const parts = projects.map(({ name }) => ({ name, ms: msByDay.get(date)?.get(name) ?? 0 })).filter(({ ms }) => ms > 0).sort((a, b) => b.ms - a.ms)
    return { key: date, cells: [formatTooltipDate(date), parts.map(({ name, ms }) => `${projectLabelBlock(name)} ${fmtDurationMsBlock(ms)}`).join('; ') || 'Nothing'] }
  })
  return <ChartAsTableBlock caption="Time spent each day" head={['Day', 'On']} rows={rows} />
})

export default function AiActivityTrendChartBlock({
  days,
  chains,
  projects,
  todayIso,
  filterProject = null,
  hideNoise = true,
  selectedDate = null,
  onSelectDate,
}: AiActivityTrendChartBlockProps) {
  // Hidden behind another place: a redraw from fresh data does not play the bars' animation.
  const animate = useRouteActivityListenerBlock(() => {})
  const [restDays, setRestDays] = useState<number[]>(() => getAiActivityRestDays())
  useEffect(() => {
    const onRestDays = () => setRestDays(getAiActivityRestDays())
    window.addEventListener(AI_ACTIVITY_REST_DAYS_EVENT, onRestDays)
    window.addEventListener('storage', onRestDays)
    return () => {
      window.removeEventListener(AI_ACTIVITY_REST_DAYS_EVENT, onRestDays)
      window.removeEventListener('storage', onRestDays)
    }
  }, [])

  // Rest-day ISO dates within the current calendar month. Historical months
  // are intentionally excluded — rest cadence is forward-looking, so past
  // days don't get recolored just because today's weekday preferences say so.
  const restDayIsos = useMemo(() => {
    if (restDays.length === 0) return [] as string[]
    const set = new Set(restDays)
    const now = new Date(todayIso + 'T00:00:00')
    const year = now.getFullYear()
    const month = now.getMonth()
    const monthLen = new Date(year, month + 1, 0).getDate()
    const out: string[] = []
    for (let d = 1; d <= monthLen; d++) {
      const date = new Date(year, month, d)
      if (set.has(date.getDay())) out.push(isoDayLocalBlock(date))
    }
    return out
  }, [restDays, todayIso])

  // First-of-month ISO dates present in the window — passive calendar
  // orientation on a multi-month view. Rendered as a faint solid gridline,
  // deliberately distinct from the amber dashed rest-day lines (structure vs
  // signal). `date` is `YYYY-MM-DD`, so the 1st is just the `-01` suffix.
  const monthStartIsos = useMemo(
    () => days.map(d => d.date).filter(date => date.endsWith('-01')),
    [days],
  )

  const visibleProjects = useMemo(() => {
    let list = projects
    if (hideNoise) list = list.filter(p => !p.isNoise)
    if (filterProject) list = list.filter(p => p.name === filterProject)
    return list
  }, [projects, hideNoise, filterProject])

  // Per-day, per-project merged duration (ms). Days only carry msg counts, so
  // duration is computed here from the chains' [start, end] windows — bucketed
  // by the day the chain started in, consistent with the heatmap/drill views.
  const durMsByDateProject = useMemo(() => {
    const byDate = new Map<string, Map<string, ActivityChain[]>>()
    for (const c of chains) {
      const localDay = wakingDayBlock(c.startedIso)
      let byProject = byDate.get(localDay)
      if (!byProject) {
        byProject = new Map()
        byDate.set(localDay, byProject)
      }
      const arr = byProject.get(c.project)
      if (arr) arr.push(c)
      else byProject.set(c.project, [c])
    }
    const out = new Map<string, Map<string, number>>()
    for (const [date, byProject] of byDate) {
      const durs = new Map<string, number>()
      for (const [project, list] of byProject) durs.set(project, mergedDurationMsBlock(list))
      out.set(date, durs)
    }
    return out
  }, [chains])

  const data = useMemo(() => {
    return days.map(d => {
      const durs = durMsByDateProject.get(d.date)
      const row: Record<string, number | string> = { date: d.date }
      for (const p of visibleProjects) {
        // Hours, so that the axis reads naturally.
        const ms = durs?.get(p.name) ?? 0
        row[p.name] = Math.round((ms / HOUR_MS) * 100) / 100
      }
      return row
    })
  }, [days, visibleProjects, durMsByDateProject])

  const yMax = useMemo(() => topOfScale(data, visibleProjects), [data, visibleProjects])

  // Dark scope drives the dark palette variant for project series colors.
  const { hostRef, isDark, grown, gutter } = useActivityChartLookBlock()
  const chart = chartPartsBlock(isDark)
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const node = hostRef.current
    if (!node) return
    const tick = () => setReady(node.clientWidth > 0 && node.clientHeight > 0)
    tick()
    const obs = new ResizeObserver(tick)
    obs.observe(node)
    return () => obs.disconnect()
  }, [hostRef])

  return (
    <div className="relative min-w-0">
    <TrendInWordsBlock days={days} projects={visibleProjects} msByDay={durMsByDateProject} />
    <div ref={hostRef} className="h-44 min-w-0">
      {ready && (
        <ResponsiveContainer
          width="100%"
          height="100%"
          minWidth={1}
          minHeight={1}
          initialDimension={{ width: 1, height: 1 }}
        >
          <ComposedChart
            data={data}
            aria-label="AI activity by day. The arrow keys move along it."
            margin={{ top: 8, right: gutter, bottom: 0, left: 0 }}
            onClick={evt => {
              if (!onSelectDate) return
              // Recharts passes the active payload's row in `activeLabel`. Toggle:
              // clicking the already-selected day clears it (matches heatmap UX).
              const payload = evt as { activeLabel?: string } | null
              const clicked = payload?.activeLabel
              if (!clicked) return
              onSelectDate(selectedDate === clicked ? null : clicked)
            }}
            style={{ cursor: onSelectDate ? 'pointer' : 'default' }}
          >
            <CartesianGrid stroke={chart.grid} vertical={false} />
            <XAxis
              dataKey="date"
              tick={{ fontSize: 10 * grown, fill: chart.axis }}
              tickLine={false}
              axisLine={false}
              interval="preserveStartEnd"
              tickFormatter={formatTickDate}
              minTickGap={24}
            />
            <YAxis
              domain={[0, yMax]}
              tick={{ fontSize: 10 * grown, fill: chart.axis }}
              tickLine={false}
              axisLine={false}
              width={gutter}
              tickFormatter={(v: number) => `${v}h`}
            />
            <Tooltip
              cursor={{ fill: chart.hover }}
              content={({ active, payload, label }) => {
                if (!active || !payload || payload.length === 0) return null
                const rows = payload
                  .filter(
                    p =>
                      typeof p.value === 'number' &&
                      (p.value as number) > 0,
                  )
                  .reverse()
                const dateIso = String(label)
                // Two projects at the same moment are one hour of the day, as in every other total.
                const shown = new Set(rows.map(r => String(r.dataKey)))
                const totalMs = mergedDurationMsBlock(chains.filter(c => shown.has(c.project) && wakingDayBlock(c.startedIso) === dateIso))
                if (rows.length === 0) return null
                return (
                  <div className="rounded-lg border border-border/60 bg-background px-3 py-2 text-label leading-4 shadow-lg">
                    <div className="flex items-baseline gap-2 text-foreground/70">
                      <span>{formatTooltipDate(dateIso)}</span>
                      <span className="ml-auto tabular-nums text-foreground/85">
                        {fmtDurationMsBlock(totalMs)}
                      </span>
                    </div>
                    <div className="mt-1 space-y-0.5">
                      {rows.map(row => {
                        const color = getProjectColor(String(row.dataKey), isDark)
                        return (
                          <div key={String(row.dataKey)} className="flex items-baseline gap-2">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ background: color.stroke }}
                            />
                            <span className="text-foreground/80">
                              {projectLabelBlock(String(row.dataKey))}
                            </span>
                            <ProjectColorNameBlock project={String(row.dataKey)} className="ml-auto tabular-nums">{fmtDurationMsBlock((row.value as number) * HOUR_MS)}</ProjectColorNameBlock>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )
              }}
            />
            {selectedDate && (
              <ReferenceLine
                x={selectedDate}
                stroke={chart.strong}
                strokeWidth={1.5}
                strokeDasharray="3 3"
                ifOverflow="extendDomain"
              />
            )}
            {monthStartIsos.map(iso => (
              <ReferenceLine
                key={`month-${iso}`}
                x={iso}
                stroke={chart.period}
                strokeWidth={1}
                ifOverflow="extendDomain"
              />
            ))}
            {restDayIsos.map(iso => (
              <ReferenceLine
                key={`rest-${iso}`}
                x={iso}
                stroke={chart.restDay}
                strokeWidth={1}
                strokeDasharray="3 3"
                ifOverflow="extendDomain"
              />
            ))}
            {visibleProjects.map(p => (
              <Bar
                key={p.name}
                dataKey={p.name}
                stackId="1"
                // Soft palette tint (same token the heatmap cells + filled areas
                // use) instead of the full-saturation stroke — reads as calm
                // pastels over the cream canvas rather than bold blocks; the
                // dark variant is richer so it doesn't muddy into the night bg.
                fill={getProjectColor(p.name, isDark).fill}
                fillOpacity={1}
                isAnimationActive={animate.current}
                animationDuration={550}
                animationEasing="ease-out"
              />
            ))}
          </ComposedChart>
        </ResponsiveContainer>
      )}
    </div>
    </div>
  )
}
