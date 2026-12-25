import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useTextGrowthBlock } from '@/components/lego_blocks/hooks/shared/useTextGrowthBlock'
import { useRouteActivityListenerBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'
import { getProjectColor } from '@/components/lego_blocks/units/aiActivityColorsBlock'
import { ProjectColorNameBlock } from '@/components/lego_blocks/units/ui/ProjectColorMarkBlock'
import { WorkspaceSegmentedBlock } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import type { ActivityChain } from '@/services/lego_blocks/units/aiActivityParserBlock'
import {
  aggregateChainsByPeriodBlock,
  aggregateProjectMetricsByPeriodBlock,
  fmtDurationMsBlock,
  type AggregateGranularity,
  type ProjectPeriodMetrics,
} from '@/services/lego_blocks/units/aiActivityStatsBlock'
import { formatUsd } from '@/services/lego_blocks/units/aiPriceTableBlock'
import { chartPartsBlock } from '@/services/lego_blocks/units/chartPaletteBlock'
import { projectLabelBlock } from '@/services/lego_blocks/units/projectRegistryBlock'

export type PeriodGraphMetricBlock = 'time' | 'chains' | 'msgs' | 'cost'

const METRICS: ReadonlyArray<{ value: PeriodGraphMetricBlock; label: string }> = [
  { value: 'time', label: 'Time' },
  { value: 'chains', label: 'Pieces of work' },
  { value: 'msgs', label: 'Messages' },
  { value: 'cost', label: 'Cost' },
]

/** Max named project segments per stacked bar — the rest roll into "other". */
const MAX_GRAPH_SERIES = 6
/** Stack key for the rolled-up remainder — parens keep it from colliding with a real project. */
const OTHER_KEY = '(other)'
/** The time of the whole period, which its parts can add up to more than. */
const TOGETHER_KEY = '(together)'

function metricValueOf(metric: PeriodGraphMetricBlock, m: ProjectPeriodMetrics): number {
  if (metric === 'time') return m.durationMs / 3_600_000
  if (metric === 'chains') return m.chains
  if (metric === 'msgs') return m.msgs
  return m.costUsd
}

function fmtMetricValue(metric: PeriodGraphMetricBlock, v: number): string {
  if (metric === 'time') return fmtDurationMsBlock(v * 3_600_000)
  if (metric === 'cost') return `~${formatUsd(v)}`
  return Math.round(v).toLocaleString()
}


/** A point for each period, with a value for each of the largest projects and one for the rest. The period's days ride along for a press on its bar. */
function graphOf(chains: ActivityChain[], granularity: AggregateGranularity, metric: PeriodGraphMetricBlock) {
  const { periods, series } = aggregateProjectMetricsByPeriodBlock(chains, granularity)
  const ranked = series
    .map(s => ({ ...s, total: metricValueOf(metric, s.totals) }))
    .filter(s => s.total > 0)
    .sort((a, b) => b.total - a.total)
  const top = ranked.slice(0, MAX_GRAPH_SERIES)
  const rest = ranked.slice(MAX_GRAPH_SERIES)
  const round = (v: number) => Math.round(v * 100) / 100
  const durations = new Map(aggregateChainsByPeriodBlock(chains, granularity).map(row => [row.key, row.durationMs]))
  const points = periods.map((p, i) => {
    const row: Record<string, number | string> = {
      label: p.label,
      startIso: p.startIso,
      endIso: p.endIso,
      // Two projects at the same moment are one hour of the period, as in the table.
      ...(metric === 'time' ? { [TOGETHER_KEY]: (durations.get(p.key) ?? 0) / 3_600_000 } : {}),
    }
    for (const s of top) row[s.project] = round(metricValueOf(metric, s.perPeriod[i]))
    if (rest.length > 0) {
      row[OTHER_KEY] = round(
        rest.reduce((a, s) => a + metricValueOf(metric, s.perPeriod[i]), 0),
      )
    }
    return row
  })
  return { points, top, hiddenCount: rest.length }
}

/** One bar a period, stacked by project: the largest few by the metric have a
 *  part of their own and the rest are one grey one, so a bar is as high as its
 *  period's total. A press on a bar selects its days. */
export default function AiActivityPeriodGraphBlock({ chains, granularity, currentPeriodKey, metric, onMetric, hasCost, isDark, onSelectRange }: {
  chains: ActivityChain[]
  granularity: AggregateGranularity
  /** The period today is in, marked behind its bar. */
  currentPeriodKey: string
  metric: PeriodGraphMetricBlock
  onMetric: (metric: PeriodGraphMetricBlock) => void
  /** Any session with tokens; without one there is no cost to choose. */
  hasCost: boolean
  isDark: boolean
  onSelectRange?: (range: { startIso: string; endIso: string }) => void
}) {
  const chart = chartPartsBlock(isDark)
  const grown = useTextGrowthBlock().small
  // Hidden behind another place: a redraw from fresh data does not play the bars' animation.
  const animate = useRouteActivityListenerBlock(() => {})

  const graph = useMemo(() => graphOf(chains, granularity, metric), [chains, granularity, metric])

  // Recharts warns and draws nothing when it is measured at no width.
  const chartHostRef = useRef<HTMLDivElement | null>(null)
  const [chartReady, setChartReady] = useState(false)
  useEffect(() => {
    const node = chartHostRef.current
    if (!node) return
    const tick = () => setChartReady(node.clientWidth > 0 && node.clientHeight > 0)
    tick()
    const obs = new ResizeObserver(tick)
    obs.observe(node)
    return () => obs.disconnect()
  }, [])
  const currentPoint = graph.points.find(p => p.startIso === currentPeriodKey)

  return (
    <div className="rounded-lg border border-border/40 bg-card/40 px-2 pb-1 pt-2">
      <div className="flex items-center justify-end pb-1.5 pr-1">
        <WorkspaceSegmentedBlock
          ariaLabel="What the graph shows"
          equalWidths
          options={METRICS.filter(m => m.value !== 'cost' || hasCost)}
          value={metric}
          onChange={onMetric}
        />
      </div>
      <div ref={chartHostRef} className="h-52 min-w-0">
        {chartReady && (
        <ResponsiveContainer
          width="100%"
          height="100%"
          minWidth={1}
          minHeight={1}
          initialDimension={{ width: 1, height: 1 }}
        >
          <BarChart
            data={graph.points}
            aria-label="AI activity over time, bar chart. The arrow keys move along it."
            margin={{ top: 6, right: 10, bottom: 0, left: -18 }}
            onClick={evt => {
              if (!onSelectRange) return
              const at = evt.activeTooltipIndex
              const point = at == null ? undefined : graph.points[Number(at)]
              if (point) onSelectRange({ startIso: String(point.startIso), endIso: String(point.endIso) })
            }}
            style={{ cursor: onSelectRange ? 'pointer' : 'default' }}
          >
            <CartesianGrid stroke={chart.grid} vertical={false} />
            {currentPoint && (
                <ReferenceArea
                  x1={String(currentPoint.label)}
                  x2={String(currentPoint.label)}
                  fill={chart.picked}
                  fillOpacity={1}
                  stroke={chart.pickedEdge}
                  strokeOpacity={0.6}
                  ifOverflow="hidden"
                />
              )}
            <XAxis
              dataKey="label"
              tick={{ fontSize: 10 * grown, fill: chart.axis }}
              tickLine={false}
              axisLine={false}
              interval="preserveStartEnd"
              minTickGap={24}
            />
            <YAxis
              tick={{ fontSize: 10 * grown, fill: chart.axis }}
              tickLine={false}
              axisLine={false}
              width={40 * grown}
              allowDecimals={false}
              tickFormatter={(v: number) =>
                metric === 'time' ? `${v}h` : metric === 'cost' ? `$${v}` : String(v)
              }
            />
            <Tooltip
              cursor={{ fill: chart.hover }}
              content={({ active, payload, label }) => (active && payload
                ? <PeriodTooltip label={String(label)} parts={payload.map(p => ({ key: String(p.dataKey), value: Number(p.value) }))} together={(payload[0]?.payload as Record<string, number> | undefined)?.[TOGETHER_KEY]} metric={metric} isDark={isDark} />
                : null)}
            />
            {graph.top.map(s => (
              <Bar
                key={s.project}
                dataKey={s.project}
                stackId="period"
                // Soft palette tint (matches the heatmap cells + trend bars)
                // instead of full-saturation stroke — calmer, less busy.
                fill={getProjectColor(s.project, isDark).fill}
                fillOpacity={1}
                isAnimationActive={animate.current}
                animationDuration={450}
                animationEasing="ease-out"
              />
            ))}
            {graph.hiddenCount > 0 && (
              <Bar
                dataKey={OTHER_KEY}
                stackId="period"
                fill={chart.rest}
                isAnimationActive={animate.current}
                animationDuration={450}
                animationEasing="ease-out"
              />
            )}
          </BarChart>
        </ResponsiveContainer>
        )}
      </div>
      <GraphLegend graph={graph} metric={metric} isDark={isDark} />
    </div>
  )
}

/** A bar's projects, the largest first, and its total. */
function PeriodTooltip({ label, parts, together, metric, isDark }: {
  label: string
  parts: Array<{ key: string; value: number }>
  /** The total, where it is not the sum of the parts. */
  together?: number
  metric: PeriodGraphMetricBlock
  isDark: boolean
}) {
  const shown = parts.filter(part => part.value > 0).sort((a, b) => b.value - a.value)
  if (shown.length === 0) return null
  return (
    <div className="rounded-lg border border-border/60 bg-background px-3 py-2 text-label leading-4 shadow-lg">
      <div className="flex items-baseline gap-3 text-foreground/70">
        {label}
        <span className="ml-auto tabular-nums text-foreground/85">
          {fmtMetricValue(metric, together ?? shown.reduce((sum, part) => sum + part.value, 0))}
        </span>
      </div>
      <div className="mt-1 space-y-0.5">
        {shown.map(({ key, value }) => {
          const isRest = key === OTHER_KEY
          return (
            <div key={key} className="flex items-baseline gap-2">
              <span
                className="h-2 w-2 rounded-full"
                style={{ background: isRest ? chartPartsBlock(isDark).rest : getProjectColor(key, isDark).stroke }}
              />
              <span className="text-foreground/80">{isRest ? key : projectLabelBlock(key)}</span>
              {isRest
                ? <span className="ml-auto pl-3 tabular-nums">{fmtMetricValue(metric, value)}</span>
                : <ProjectColorNameBlock project={key} className="ml-auto pl-3 tabular-nums">{fmtMetricValue(metric, value)}</ProjectColorNameBlock>}
            </div>
          )
        })}
      </div>
    </div>
  )
}

/** Each project's colour, name and total below the bars. */
function GraphLegend({ graph, metric, isDark }: { graph: ReturnType<typeof graphOf>; metric: PeriodGraphMetricBlock; isDark: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-1 pb-1 pt-1.5">
      {graph.top.map(s => {
        const color = getProjectColor(s.project, isDark)
        return (
          <span
            key={s.project}
            className="inline-flex items-center gap-1.5 text-micro text-foreground/70"
          >
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: color.stroke }} />
            {projectLabelBlock(s.project)}
            <span className="tabular-nums text-muted-foreground">
              {fmtMetricValue(metric, s.total)}
            </span>
          </span>
        )
      })}
      {graph.hiddenCount > 0 && (
        <span className="inline-flex items-center gap-1.5 text-micro text-muted-foreground">
          <span className="h-1.5 w-1.5 rounded-full" style={{ background: chartPartsBlock(isDark).rest }} />
          other · {graph.hiddenCount} more project{graph.hiddenCount === 1 ? '' : 's'}
        </span>
      )}
    </div>
  )
}
