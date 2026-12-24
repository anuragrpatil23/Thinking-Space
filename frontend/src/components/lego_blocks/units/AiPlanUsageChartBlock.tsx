import { ProjectColorNameBlock } from '@/components/lego_blocks/units/ui/ProjectColorMarkBlock'
import { appLocaleBlock } from '@/services/lego_blocks/units/regionFormatBlock'
import { memo, useEffect, useMemo, useState } from 'react'
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  formatPlanUsagePctBlock,
  planUsageWeekLabelsBlock,
  type PlanUsageDayBlock,
  type PlanUsageWeekBlock,
} from '@/services/lego_blocks/units/aiPlanUsageHistoryBlock'
import { CHART_GUTTER_PX, LEGEND_TOP_PROJECTS, getProjectColor } from '@/components/lego_blocks/units/aiActivityColorsBlock'
import { projectLabelBlock } from '@/services/lego_blocks/units/projectRegistryBlock'
import { useDarkModeClassBlock } from '@/components/lego_blocks/hooks/shared/useDarkModeClassBlock'
import { useRouteActivityListenerBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'
import { chartPartsBlock } from '@/services/lego_blocks/units/chartPaletteBlock'

interface AiPlanUsageChartBlockProps {
  /** One row per day on the x-axis, oldest first. */
  days: PlanUsageDayBlock[]
  /** When set, only that project's share is plotted. */
  filterProject?: string | null
  /**
   * The provider's limit weeks. Each one under the visible days gets a faint
   * band, so the weekly reset shows, and its total, which passes 100% when the
   * meter was wiped early and filled again.
   */
  weeks?: readonly PlanUsageWeekBlock[]
}

interface WeekSpanBlock {
  x1: string
  x2: string
  label: string | null
  shaded: boolean
}

/** Past this many weeks on screen, only a week over the limit is labelled. */
const LABEL_EVERY_WEEK_UP_TO = 8

/** Which visible days fall in each week: a day belongs to the week its noon is in. */
function weekSpansBlock(days: PlanUsageDayBlock[], weeks: readonly PlanUsageWeekBlock[], plotPx: number): WeekSpanBlock[] {
  const spans: Array<{ week: PlanUsageWeekBlock; x1: string; x2: string; days: number }> = []
  for (const day of days) {
    const noon = new Date(`${day.date}T12:00:00`).getTime() / 1000
    const week = weeks.find(w => noon >= w.startsAt && noon < w.endsAt)
    if (!week) continue
    const last = spans[spans.length - 1]
    if (last?.week === week) { last.x2 = day.date; last.days++ }
    else spans.push({ week, x1: day.date, x2: day.date, days: 1 })
  }
  const labelAll = spans.length <= LABEL_EVERY_WEEK_UP_TO
  const labels = planUsageWeekLabelsBlock(spans.map(({ week, days: count }) => ({
    // A week whose start the capture missed has a total that is too low.
    pct: week.complete && (labelAll || week.pct > 100) ? week.pct : null,
    widthPx: (plotPx / days.length) * count,
  })))
  return spans.map(({ week, x1, x2 }, i) => ({
    x1,
    x2,
    label: labels[i],
    // Every other week by its own reset, so a band keeps its shade as the range moves.
    shaded: Math.round(week.endsAt / (7 * 24 * 60 * 60)) % 2 === 0,
  }))
}

/** Dataset key for usage no known session accounts for. Not a project name. */
const UNATTRIBUTED_KEY = '__unattributed'

// The axis asks for every tick's label on every frame of the bars' animation; a label is made once.
const TICK_DATE = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' })
const tickLabels = new Map<string, string>()

function formatTickDate(iso: string): string {
  let label = tickLabels.get(iso)
  if (label === undefined) {
    label = TICK_DATE.format(new Date(iso + 'T00:00:00'))
    tickLabels.set(iso, label)
  }
  return label
}

function formatTooltipDate(iso: string): string {
  const d = new Date(iso + 'T00:00:00')
  return d.toLocaleDateString(appLocaleBlock(), { weekday: 'short', month: 'short', day: 'numeric' })
}

/**
 * How much of the weekly plan limit each day used, stacked by project.
 *
 * Deliberately the Trend chart's twin — same axes, same palette, same height —
 * so the two read as one pair: Trend is the time spent, this is what that time
 * cost against the plan.
 */
/** Data-key suffix for a project's agent part. A NUL can't occur in a name. */
const AGENT_SUFFIX = '\u0000agent'

function AiPlanUsageChartBlock({
  days,
  filterProject = null,
  weeks = [],
}: AiPlanUsageChartBlockProps) {
  // Hidden behind another place: a redraw from fresh data does not play the bars' animation.
  const animate = useRouteActivityListenerBlock(() => {})
  // Largest total first, so the stack order is stable across days and the
  // project that used the most sits on the baseline.
  const projectTotals = useMemo(() => {
    const totals = new Map<string, number>()
    for (const day of days) {
      for (const [name, pct] of Object.entries(day.byProject)) {
        totals.set(name, (totals.get(name) ?? 0) + pct)
      }
    }
    return Array.from(totals.entries()).sort((a, b) => b[1] - a[1])
  }, [days])
  const projects = useMemo(() => {
    const names = projectTotals.map(([name]) => name)
    return filterProject ? names.filter(name => name === filterProject) : names
  }, [projectTotals, filterProject])
  // Legend: the biggest few, then "+N more". The chart keeps every colour and
  // the hover card lists every project; the legend is the at-a-glance summary.
  const legendRows = projectTotals.filter(([name, pct]) => pct > 0 && projects.includes(name))
  const legend = legendRows.slice(0, LEGEND_TOP_PROJECTS)
  const legendMore = legendRows.length - legend.length

  // A project filter asks "what did this project use" — usage nobody can be
  // tied to is not an answer to that, so it leaves the chart with the others.
  const showUnattributed = !filterProject && days.some(day => day.unattributed > 0)

  const data = useMemo(
    () =>
      days.map(day => {
        const row: Record<string, number | string> = { date: day.date }
        // Each project is two stacked parts of one total: the person's (solid)
        // and the agents' (hatched). They share one limit, so both always show.
        for (const name of projects) {
          const agent = day.agentByProject?.[name] ?? 0
          row[name] = Math.max(0, (day.byProject[name] ?? 0) - agent)
          if (agent > 0) row[`${name}${AGENT_SUFFIX}`] = agent
        }
        if (showUnattributed) row[UNATTRIBUTED_KEY] = day.unattributed
        return row
      }),
    [days, projects, showUnattributed],
  )

  const yMax = useMemo(() => {
    let max = 0
    for (const row of data) {
      let sum = 0
      for (const [key, value] of Object.entries(row)) {
        if (key !== 'date') sum += value as number
      }
      if (sum > max) max = sum
    }
    return Math.max(4, Math.ceil(max * 1.15))
  }, [data])


  const { hostRef, isDark } = useDarkModeClassBlock()
  const chart = chartPartsBlock(isDark)
  /** The chart's width, 0 until it has a place to be drawn in. */
  const [width, setWidth] = useState(0)
  const spans = useMemo(() => weekSpansBlock(days, weeks, width - 2 * CHART_GUTTER_PX), [days, weeks, width])
  useEffect(() => {
    const node = hostRef.current
    if (!node) return
    const tick = () => setWidth(node.clientHeight > 0 ? node.clientWidth : 0)
    tick()
    const obs = new ResizeObserver(tick)
    obs.observe(node)
    return () => obs.disconnect()
  }, [hostRef])

  return (
    <div className="min-w-0">
    <div ref={hostRef} className="h-44 min-w-0">
      {width > 0 && (
        <ResponsiveContainer
          width="100%"
          height="100%"
          minWidth={1}
          minHeight={1}
          initialDimension={{ width: 1, height: 1 }}
        >
          <ComposedChart
            data={data}
            aria-label="Plan use over time. The arrow keys move along it."
            margin={{ top: spans.some(span => span.label) ? 22 : 8, right: CHART_GUTTER_PX, bottom: 0, left: 0 }}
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
              // Same width as the Trend chart's axis, so the two plots' bars
              // sit on the same dates down the card.
              width={CHART_GUTTER_PX}
              allowDecimals={false}
              tickFormatter={(v: number) => `${v}%`}
            />
            <Tooltip
              cursor={{ fill: chart.hover }}
              content={({ active, payload, label }) => {
                if (!active || !payload || payload.length === 0) return null
                const rows = payload
                  .filter(p => typeof p.value === 'number' && (p.value as number) > 0)
                  .reverse()
                if (rows.length === 0) return null
                const total = rows.reduce((n, r) => n + (r.value as number), 0)
                return (
                  <div className="rounded-lg border border-border/60 bg-background/95 px-3 py-2 text-label leading-4 shadow-lg backdrop-blur">
                    <div className="flex items-baseline gap-3 text-foreground/70">
                      <span>{formatTooltipDate(String(label))}</span>
                      <span className="ml-auto tabular-nums text-foreground/85">
                        {formatPlanUsagePctBlock(total)} of the week
                      </span>
                    </div>
                    <div className="mt-1 space-y-0.5">
                      {rows.map(row => {
                        const rawKey = String(row.dataKey)
                        const unattributed = rawKey === UNATTRIBUTED_KEY
                        const isAgent = rawKey.endsWith(AGENT_SUFFIX)
                        const key = isAgent ? rawKey.slice(0, -AGENT_SUFFIX.length) : rawKey
                        const stroke = unattributed
                          ? chart.rest
                          : getProjectColor(key, isDark).stroke
                        return (
                          <div key={rawKey} className="flex items-baseline gap-2">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={isAgent ? { boxShadow: `inset 0 0 0 1px ${stroke}` } : { background: stroke }}
                            />
                            <span className="text-foreground/80">
                              {unattributed ? 'Not from a session here' : projectLabelBlock(key)}
                              {isAgent && <span className="text-muted-foreground/70"> · agents</span>}
                            </span>
                            {unattributed
                              ? <span className="ml-auto tabular-nums">{formatPlanUsagePctBlock(row.value as number)}</span>
                              : <ProjectColorNameBlock project={key} className="ml-auto tabular-nums">{formatPlanUsagePctBlock(row.value as number)}</ProjectColorNameBlock>}
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )
              }}
            />
            {spans.map(span => (
              <ReferenceArea
                key={span.x1}
                x1={span.x1}
                x2={span.x2}
                fill={span.shaded ? chart.shade : 'transparent'}
                fillOpacity={1}
                ifOverflow="visible"
                label={
                  span.label
                    ? { value: span.label, position: 'top', fontSize: 10, fill: chart.label }
                    : undefined
                }
              />
            ))}
            <defs>
              {projects.map((name, i) => (
                <pattern key={name} id={`plan-agent-hatch-${i}`} patternUnits="userSpaceOnUse" width="6" height="6" patternTransform="rotate(45)">
                  <rect width="3" height="6" fill={getProjectColor(name, isDark).fill} />
                </pattern>
              ))}
            </defs>
            {projects.flatMap((name, i) => [
              <Bar
                key={name}
                dataKey={name}
                stackId="1"
                fill={getProjectColor(name, isDark).fill}
                fillOpacity={1}
                isAnimationActive={animate.current}
                animationDuration={550}
                animationEasing="ease-out"
              />,
              // The agents' part sits right on top of the same project's
              // solid part, hatched — the mark agent time has everywhere.
              <Bar
                key={`${name}${AGENT_SUFFIX}`}
                dataKey={`${name}${AGENT_SUFFIX}`}
                stackId="1"
                fill={`url(#plan-agent-hatch-${i})`}
                isAnimationActive={animate.current}
                animationDuration={550}
                animationEasing="ease-out"
              />,
            ])}
            {showUnattributed && (
              <Bar
                dataKey={UNATTRIBUTED_KEY}
                stackId="1"
                fill={chart.rest}
                isAnimationActive={animate.current}
                animationDuration={550}
                animationEasing="ease-out"
              />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      )}
    </div>
    {legend.length > 0 && (
      <div data-activity-names="" className="mt-4 flex flex-wrap gap-x-5 gap-y-1.5 text-caption"
        style={{ paddingLeft: CHART_GUTTER_PX }}>
        {legend.map(([name, pct]) => (
          <span key={name} className="inline-flex items-baseline gap-1.5">
            <span
              className="h-1.5 w-1.5 shrink-0 self-center rounded-full"
              style={{ background: getProjectColor(name, isDark).stroke }}
            />
            <span className="text-muted-foreground">{projectLabelBlock(name)}</span>
            <span className="tabular-nums text-foreground/80">{formatPlanUsagePctBlock(pct)}</span>
          </span>
        ))}
        {legendMore > 0 && <span className="text-muted-foreground/60">+{legendMore} more</span>}
      </div>
    )}
    </div>
  )
}

// Drawn again only when its own days, weeks or project change: a redraw of the panel around it
// (opening a day, a hover card) otherwise sent every bar back through Recharts' animation.
export default memo(AiPlanUsageChartBlock)
