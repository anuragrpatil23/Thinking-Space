import { appLocaleBlock } from '@/services/lego_blocks/units/regionFormatBlock'
import { memo, useMemo } from 'react'
import { useElementSizeBlock } from '@/components/lego_blocks/hooks/shared/useElementSizeBlock'
import { ScienceChartBlock } from '@/components/lego_blocks/units/ui/ScienceChartBlock'
import type { ScienceBarRowBlock, ScienceBarSeriesBlock } from '@/components/lego_blocks/units/ui/scienceChartTypesBlock'
import {
  formatPlanUsagePctBlock,
  planUsageWeekLabelsBlock,
  type PlanUsageDayBlock,
  type PlanUsageWeekBlock,
} from '@/services/lego_blocks/units/aiPlanUsageHistoryBlock'
import ChartAsTableBlock from '@/components/lego_blocks/units/ChartAsTableBlock'
import { CHART_GUTTER_PX, CHART_ROOM_CLASS_BLOCK, LEGEND_TOP_PROJECTS, REST_SURFACE_BLOCK, getProjectColor, projectSurfaceBlock } from '@/components/lego_blocks/units/aiActivityColorsBlock'
import { projectLabelBlock } from '@/services/lego_blocks/units/projectRegistryBlock'
import { useDarkModeClassBlock } from '@/components/lego_blocks/hooks/shared/useDarkModeClassBlock'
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

/** Past this many weeks on screen, only a week over the limit is labelled. */
const LABEL_EVERY_WEEK_UP_TO = 8

/** Which visible days fall in each week: a day belongs to the week its noon is in. */
function weekSpansBlock(days: PlanUsageDayBlock[], weeks: readonly PlanUsageWeekBlock[], plotPx: number) {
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
    from: x1,
    to: x2,
    label: labels[i] ?? undefined,
    // Every other week by its own reset, so a band keeps its shade as the range moves.
    isShaded: Math.round(week.endsAt / (7 * 24 * 60 * 60)) % 2 === 0,
  }))
}

/** One colour in a day's bar. `project` is null for usage no known session accounts for. */
interface UsagePartBlock {
  project: string | null
  agent: boolean
  pct: number
}

/** One day: what it used in all, and of what, lowest first. */
interface UsageDayRowBlock {
  date: string
  total: number
  parts: UsagePartBlock[]
}

const OF_THE_WEEK = { name: '', format: (value: number) => `${value}%`, isWhole: true }
const partNameBlock = ({ project, agent }: Pick<UsagePartBlock, 'project' | 'agent'>) => (project === null ? 'Not from a session here' : `${projectLabelBlock(project)}${agent ? ' · agents' : ''}`)
/** The mark before a part's name: striped for what agents did, as in the bar. */
function markOf({ project, agent }: UsagePartBlock, isDark: boolean): string {
  const color = project === null ? chartPartsBlock(isDark).rest : getProjectColor(project, isDark).stroke
  return agent ? `repeating-linear-gradient(45deg, ${color} 0 2px, transparent 2px 4px)` : color
}
const partKeyBlock = (part: UsagePartBlock) => `${part.project === null ? 'rest' : `project:${part.project}`}${part.agent ? ':agent' : ''}`

const TICK_DATE = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' })
const formatTickDate = (iso: string) => TICK_DATE.format(new Date(iso + 'T00:00:00'))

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
const usageRows = (rows: UsageDayRowBlock[]) => rows.map(({ date, total, parts }) => ({
  key: date,
  cells: [
    formatTooltipDate(date),
    formatPlanUsagePctBlock(total),
    [...parts].reverse().map(part => `${part.project === null ? 'Not from a session here' : projectLabelBlock(part.project)}${part.agent ? ', agents' : ''} ${formatPlanUsagePctBlock(part.pct)}`).join('; '),
  ],
}))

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

  // A colour for each kind of part there is, in the order of the pile: a project's own, then its agents' striped on it.
  const { series, rows } = useMemo(() => {
    const there = new Map(data.flatMap(day => day.parts.map(part => [partKeyBlock(part), part] as const)))
    const order = [...projects.flatMap(project => [{ project, agent: false }, { project, agent: true }]), { project: null, agent: false }]
      .map(part => there.get(partKeyBlock({ ...part, pct: 0 }))).filter(part => part !== undefined)
    return {
      series: order.map((part): ScienceBarSeriesBlock => ({ key: partKeyBlock(part), name: partNameBlock(part), isHatched: part.agent, color: part.project === null ? REST_SURFACE_BLOCK : projectSurfaceBlock(part.project) })),
      rows: data.map((day): ScienceBarRowBlock => {
        const own = new Map(day.parts.map(part => [partKeyBlock(part), part.pct]))
        return { key: day.date, name: formatTickDate(day.date), values: order.map(part => own.get(partKeyBlock(part)) ?? null), total: day.parts.length > 0 ? day.total : null }
      }),
    }
  }, [data, projects])
  const byDate = useMemo(() => new Map(data.map(day => [day.date, day])), [data])
  const { hostRef, isDark } = useDarkModeClassBlock<HTMLDivElement>()
  const { width } = useElementSizeBlock(hostRef)
  const spans = useMemo(() => weekSpansBlock(days, weeks, width - 2 * CHART_GUTTER_PX), [days, weeks, width])

  return (
    <div ref={hostRef} className="relative min-w-0">
    <ChartAsTableBlock caption="Weekly limit used each day" head={['Day', 'Used', 'By']} rows={usageRows(data)} />
    <ScienceChartBlock
      bare
      kind="bars"
      layout="stack"
      isTime
      isQuiet
      legend={false}
      tall={150}
      className={CHART_ROOM_CLASS_BLOCK}
      title="Plan use over time"
      measure={OF_THE_WEEK}
      say={formatPlanUsagePctBlock}
      series={series}
      rows={rows}
      spans={spans}
      tip={row => ({
        title: formatTooltipDate(row.key),
        side: `${formatPlanUsagePctBlock(row.total ?? 0)} of the week`,
        rows: [...byDate.get(row.key)?.parts ?? []].reverse().map(part => ({ key: partKeyBlock(part), name: partNameBlock(part), value: formatPlanUsagePctBlock(part.pct), color: markOf(part, isDark) })),
      })}
    />
    <UsageLegendBlock rows={legend} more={legendMore} isDark={isDark} />
    </div>
  )
}

// Drawn again only when its own days, weeks or project change, not with every redraw of the panel around it.
export default memo(AiPlanUsageChartBlock)
