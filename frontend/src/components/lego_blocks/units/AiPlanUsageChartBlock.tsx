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
  type BarShapeProps,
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

/** One colour in a day's bar. `project` is null for usage no known session accounts for. */
interface UsagePartBlock {
  project: string | null
  agent: boolean
  pct: number
}

/** One day as Recharts gets it: a single bar of `total`, whose colours are `parts`, lowest first. */
interface UsageDayRowBlock {
  date: string
  total: number
  parts: UsagePartBlock[]
}

/** Four decimals, as Recharts writes its own shapes. */
const px = (n: number) => Number(n.toFixed(4))

const partKeyBlock = (part: UsagePartBlock) => `${part.project === null ? 'rest' : `project:${part.project}`}${part.agent ? ':agent' : ''}`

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

/** The projects that used the most, and how many more there are. */
function UsageLegendBlock({ rows, more, isDark }: { rows: Array<[string, number]>; more: number; isDark: boolean }) {
  if (rows.length === 0) return null
  return (
    <div data-activity-names="" className="mt-4 flex flex-wrap gap-x-5 gap-y-1.5 text-caption"
      style={{ paddingLeft: CHART_GUTTER_PX }}>
      {rows.map(([name, pct]) => (
        <span key={name} className="inline-flex items-baseline gap-1.5">
          <span
            className="h-1.5 w-1.5 shrink-0 self-center rounded-full"
            style={{ background: getProjectColor(name, isDark).stroke }}
          />
          <span className="text-muted-foreground">{projectLabelBlock(name)}</span>
          <span className="tabular-nums text-foreground/80">{formatPlanUsagePctBlock(pct)}</span>
        </span>
      ))}
      {more > 0 && <span className="text-muted-foreground">+{more} more</span>}
    </div>
  )
}

/** The same days in words, for who hears the page: the arrow keys show a day's card, which nothing reads out. */
function UsageTableBlock({ rows }: { rows: UsageDayRowBlock[] }) {
  return (
    <table className="sr-only">
      <caption>Weekly limit used each day</caption>
      <thead><tr><th scope="col">Day</th><th scope="col">Used</th><th scope="col">By</th></tr></thead>
      <tbody>
        {rows.map(({ date, total, parts }) => (
          <tr key={date}>
            <th scope="row">{formatTooltipDate(date)}</th>
            <td>{formatPlanUsagePctBlock(total)}</td>
            <td>{[...parts].reverse().map(part => `${part.project === null ? 'Not from a session here' : projectLabelBlock(part.project)}${part.agent ? ', agents' : ''} ${formatPlanUsagePctBlock(part.pct)}`).join('; ')}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/**
 * How much of the weekly plan limit each day used, stacked by project.
 *
 * Deliberately the Trend chart's twin — same axes, same palette, same height —
 * so the two read as one pair: Trend is the time spent, this is what that time
 * cost against the plan.
 */
function AiPlanUsageChartBlock({
  days,
  filterProject = null,
  weeks = [],
}: AiPlanUsageChartBlockProps) {
  // Hidden behind another place, the bars do not play their animation.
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
      days.map((day): UsageDayRowBlock => {
        const parts: UsagePartBlock[] = []
        // Each project is two stacked parts of one total: the person's (solid) and the agents'
        // (hatched), right on top. They share one limit, so both always show.
        for (const project of projects) {
          const agent = day.agentByProject?.[project] ?? 0
          parts.push(
            { project, agent: false, pct: Math.max(0, (day.byProject[project] ?? 0) - agent) },
            { project, agent: true, pct: agent },
          )
        }
        if (showUnattributed) parts.push({ project: null, agent: false, pct: day.unattributed })
        const drawn = parts.filter(part => part.pct > 0)
        return { date: day.date, total: drawn.reduce((sum, part) => sum + part.pct, 0), parts: drawn }
      }),
    [days, projects, showUnattributed],
  )

  const yMax = useMemo(
    () => Math.max(4, Math.ceil(Math.max(0, ...data.map(row => row.total)) * 1.15)),
    [data],
  )

  // The bars grow when other days or another project come on screen, not when a refresh moves a
  // figure. CSS grows them all at once: Recharts' own animation draws every bar again each frame.
  const shown = `${days[0]?.date} ${days.length} ${filterProject ?? ''}`
  // eslint-disable-next-line react-hooks/exhaustive-deps -- asked once for each `shown`
  const grows = useMemo(() => animate.current, [shown])

  const { hostRef, isDark } = useDarkModeClassBlock()
  const chart = chartPartsBlock(isDark)
  const partColor = (part: UsagePartBlock) =>
    part.project === null ? { fill: chart.rest, stroke: chart.rest } : getProjectColor(part.project, isDark)
  /** A day's whole stack in one shape: a Bar per project costs five components for every colour of every day. */
  const drawDay = ({ x, y, width: wide, height, payload }: BarShapeProps) => {
    const { total, parts } = payload as UsageDayRowBlock
    if (parts.length === 0) return <></>
    let top = y + height
    return (
      <g>
        {parts.map(part => {
          const tall = (part.pct / total) * height
          top -= tall
          return (
            <path
              key={partKeyBlock(part)}
              d={`M ${px(x)},${px(top)} h ${px(wide)} v ${px(tall)} h ${px(-wide)} Z`}
              fill={part.agent ? `url(#plan-agent-hatch-${projects.indexOf(part.project ?? '')})` : partColor(part).fill}
            />
          )
        })}
      </g>
    )
  }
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
    <div className="relative min-w-0">
    <UsageTableBlock rows={data} />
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
                const { total, parts } = payload[0].payload as UsageDayRowBlock
                if (parts.length === 0) return null
                return (
                  <div className="rounded-lg border border-border/60 bg-background px-3 py-2 text-label leading-4 shadow-lg">
                    <div className="flex items-baseline gap-3 text-foreground/70">
                      <span>{formatTooltipDate(String(label))}</span>
                      <span className="ml-auto tabular-nums text-foreground/85">
                        {formatPlanUsagePctBlock(total)} of the week
                      </span>
                    </div>
                    <div className="mt-1 space-y-0.5">
                      {[...parts].reverse().map(part => {
                        const { project, agent } = part
                        const { stroke } = partColor(part)
                        return (
                          <div key={partKeyBlock(part)} className="flex items-baseline gap-2">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={agent ? { boxShadow: `inset 0 0 0 1px ${stroke}` } : { background: stroke }}
                            />
                            <span className="text-foreground/80">
                              {project === null ? 'Not from a session here' : projectLabelBlock(project)}
                              {agent && <span className="text-muted-foreground"> · agents</span>}
                            </span>
                            {project === null
                              ? <span className="ml-auto tabular-nums">{formatPlanUsagePctBlock(part.pct)}</span>
                              : <ProjectColorNameBlock project={project} className="ml-auto tabular-nums">{formatPlanUsagePctBlock(part.pct)}</ProjectColorNameBlock>}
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
            <Bar
              dataKey="total"
              key={shown}
              shape={drawDay}
              isAnimationActive={false}
              className={grows ? 'ltm-chart-grow' : undefined}
            />
          </ComposedChart>
        </ResponsiveContainer>
      )}
    </div>
    <UsageLegendBlock rows={legend} more={legendMore} isDark={isDark} />
    </div>
  )
}

// Drawn again only when its own days, weeks or project change: a redraw of the panel around it
// (opening a day, a hover card) otherwise sent every bar back through Recharts' animation.
export default memo(AiPlanUsageChartBlock)
