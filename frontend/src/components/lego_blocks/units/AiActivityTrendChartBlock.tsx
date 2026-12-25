import { ProjectColorNameBlock } from '@/components/lego_blocks/units/ui/ProjectColorMarkBlock'
import { appLocaleBlock } from '@/services/lego_blocks/units/regionFormatBlock'
import { useMemo, useEffect, useState } from 'react'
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
import { CHART_GUTTER_PX, getProjectColor } from '@/components/lego_blocks/units/aiActivityColorsBlock'
import { projectLabelBlock } from '@/services/lego_blocks/units/projectRegistryBlock'
import { useDarkModeClassBlock } from '@/components/lego_blocks/hooks/shared/useDarkModeClassBlock'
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
        // Plot hours so the y-axis reads naturally; ms kept for label/tooltip
        // formatting via the `__durMs:<project>` sidecar keys.
        const ms = durs?.get(p.name) ?? 0
        row[p.name] = Math.round((ms / HOUR_MS) * 100) / 100
        row[`__durMs:${p.name}`] = ms
      }
      return row
    })
  }, [days, visibleProjects, durMsByDateProject])

  const yMax = useMemo(() => {
    let max = 0
    for (const row of data) {
      let sum = 0
      for (const p of visibleProjects) sum += (row[p.name] as number) ?? 0
      if (sum > max) max = sum
    }
    return Math.max(1, Math.ceil(max * 1.15))
  }, [data, visibleProjects])

  // Anchor each duration label just above that day's stacked peak — following
  // the curve so labels hover over the silhouette. The anchor is the stacked
  // hours for the day; `__dayDurMs` carries the same total in ms for the pill.
  const dataWithAnchor = useMemo(
    () =>
      data.map(row => {
        let stackHours = 0
        let stackMs = 0
        for (const p of visibleProjects) {
          stackHours += (row[p.name] as number) ?? 0
          stackMs += (row[`__durMs:${p.name}`] as number) ?? 0
        }
        return { ...row, __topAnchor: stackHours, __dayDurMs: stackMs }
      }),
    [data, visibleProjects],
  )

  // Dark scope drives both the duration-pill text color and the dark palette
  // variant for project series colors.
  const { hostRef, isDark } = useDarkModeClassBlock()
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
            data={dataWithAnchor}
            aria-label="AI activity by day. The arrow keys move along it."
            margin={{ top: 8, right: CHART_GUTTER_PX, bottom: 0, left: 0 }}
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
              tick={{ fontSize: 10, fill: chart.axis }}
              tickLine={false}
              axisLine={false}
              interval="preserveStartEnd"
              tickFormatter={formatTickDate}
              minTickGap={24}
            />
            <YAxis
              domain={[0, yMax]}
              tick={{ fontSize: 10, fill: chart.axis }}
              tickLine={false}
              axisLine={false}
              width={CHART_GUTTER_PX}
              tickFormatter={(v: number) => `${v}h`}
            />
            <Tooltip
              cursor={{ fill: chart.hover }}
              content={({ active, payload, label }) => {
                if (!active || !payload || payload.length === 0) return null
                // Only the project bars carry a numeric hours value; sidecar/
                // anchor keys are strings-or-hidden so they fall out here.
                const rows = payload
                  .filter(
                    p =>
                      typeof p.value === 'number' &&
                      (p.value as number) > 0 &&
                      !String(p.dataKey).startsWith('__'),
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
  )
}
