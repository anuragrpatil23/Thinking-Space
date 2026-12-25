import { useMemo, useState } from 'react'
import { getProjectColor, projectSurfaceBlock, REST_SURFACE_BLOCK } from '@/components/lego_blocks/units/aiActivityColorsBlock'
import { scienceBarAddsUpBlock } from '@/services/lego_blocks/units/scienceBarsReadBlock'
import { ScienceChartBlock } from '@/components/lego_blocks/units/ui/ScienceChartBlock'
import type { ScienceBarRowBlock } from '@/components/lego_blocks/units/ui/scienceChartTypesBlock'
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

const AXES: Record<PeriodGraphMetricBlock, { name: string; format: (value: number) => string }> = {
  time: { name: 'Hours', format: value => `${value}h` },
  chains: { name: 'Pieces of work', format: value => value.toLocaleString() },
  msgs: { name: 'Messages', format: value => value.toLocaleString() },
  cost: { name: 'Cost', format: value => `$${value.toLocaleString()}` },
}

/** Max named project segments per stacked bar — the rest roll into "other". */
const MAX_GRAPH_SERIES = 6
/** Stack key for the rolled-up remainder — parens keep it from colliding with a real project. */
const OTHER_KEY = '(other)'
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


/** A bar for each period, with an amount for each of the largest projects and one for the rest. */
function graphOf(chains: ActivityChain[], granularity: AggregateGranularity, metric: PeriodGraphMetricBlock) {
  const { periods, series } = aggregateProjectMetricsByPeriodBlock(chains, granularity)
  const ranked = series
    .map(s => ({ ...s, total: metricValueOf(metric, s.totals) }))
    .filter(s => s.total > 0)
    .sort((a, b) => b.total - a.total)
  const top = ranked.slice(0, MAX_GRAPH_SERIES)
  const rest = ranked.slice(MAX_GRAPH_SERIES)
  const durations = new Map(aggregateChainsByPeriodBlock(chains, granularity).map(row => [row.key, row.durationMs]))
  const rows = periods.map((p, i): ScienceBarRowBlock => ({
    key: p.startIso,
    name: p.label,
    values: [
      ...top.map(s => metricValueOf(metric, s.perPeriod[i])),
      ...(rest.length > 0 ? [rest.reduce((sum, s) => sum + metricValueOf(metric, s.perPeriod[i]), 0)] : []),
    ],
    // Two projects at the same moment are one hour of the period, as in the table.
    ...(metric === 'time' ? { total: (durations.get(p.key) ?? 0) / 3_600_000 } : {}),
  }))
  return { rows, top, hiddenCount: rest.length, days: new Map(periods.map(p => [p.startIso, { startIso: p.startIso, endIso: p.endIso }])) }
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
  const graph = useMemo(() => graphOf(chains, granularity, metric), [chains, granularity, metric])

  const [lit, setLit] = useState<string | null>(null)
  const colours = useMemo(() => [
    ...graph.top.map(s => ({ key: s.project, name: projectLabelBlock(s.project), color: projectSurfaceBlock(s.project) })),
    ...(graph.hiddenCount > 0 ? [{ key: OTHER_KEY, name: OTHER_KEY, color: REST_SURFACE_BLOCK }] : []),
  ], [graph])
  const say = useMemo(() => (value: number) => fmtMetricValue(metric, value), [metric])
  const { name: measured, format } = AXES[metric]

  return (
    <div className="rounded-lg border border-border/40 bg-card/40 px-3 pb-2 pt-2">
      <ScienceChartBlock
        bare="tabbed"
        kind="bars"
        layout="stack"
        isTime
        legend={false}
        tall={190}
        title="AI activity over time"
        rowWord="Period"
        measure={{ name: measured, format, isWhole: metric !== 'cost' }}
        say={say}
        series={colours}
        rows={graph.rows}
        picked={currentPeriodKey}
        lit={lit}
        tip={row => tipOf(row, colours, isDark, say)}
        onPick={onSelectRange && ((row) => { const days = graph.days.get(row.key); if (days) onSelectRange(days) })}
        choices={(
          <WorkspaceSegmentedBlock
            ariaLabel="What the graph shows"
            equalWidths
            options={METRICS.filter(m => m.value !== 'cost' || hasCost)}
            value={metric}
            onChange={onMetric}
          />
        )}
      />
      <GraphLegend graph={graph} metric={metric} isDark={isDark} onLit={setLit} />
    </div>
  )
}

/** A bar's projects, the largest first, and its total. */
function tipOf(row: ScienceBarRowBlock, colours: ReadonlyArray<{ key: string; name: string }>, isDark: boolean, say: (value: number) => string) {
  const parts = colours.map((one, at) => ({ ...one, value: row.values[at] ?? 0 })).filter(part => part.value > 0).sort((a, b) => b.value - a.value)
  return {
    title: row.name,
    side: `${say(row.total ?? parts.reduce((sum, part) => sum + part.value, 0))}${scienceBarAddsUpBlock(row) ? '' : ' together'}`,
    rows: parts.map(({ key, name, value }) => ({ key, name, value: say(value), color: key === OTHER_KEY ? chartPartsBlock(isDark).rest : getProjectColor(key, isDark).stroke })),
  }
}

/** Each project's colour, name and total below the bars. */
function GraphLegend({ graph, metric, isDark, onLit }: { onLit: (project: string | null) => void; graph: ReturnType<typeof graphOf>; metric: PeriodGraphMetricBlock; isDark: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-1 pb-1 pt-1.5" onPointerLeave={() => onLit(null)}>
      {graph.top.map(s => {
        const color = getProjectColor(s.project, isDark)
        return (
          <span
            key={s.project}
            onPointerEnter={() => onLit(s.project)}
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
