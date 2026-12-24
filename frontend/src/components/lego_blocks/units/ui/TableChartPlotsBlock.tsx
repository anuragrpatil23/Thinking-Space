import { ChartBlock, type ChartMarkBlock, type ChartRowBlock, type ChartSeriesBlock } from '@/components/lego_blocks/units/ui/ChartBlock'
import { CHART_SERIES_COLORS_BLOCK } from '@/components/lego_blocks/units/ui/ChartCanvasBlock'
import { chartFineDecimalsBlock } from '@/services/lego_blocks/units/chartScaleBlock'
import {
  sayTableChartTotalBlock,
  tableChartNameBlock,
  type TableChartBarBlock,
  type TableChartChoiceBlock,
  type TableChartFieldBlock,
  type TableChartMeasureBlock,
  type tableChartDataBlock,
} from '@/services/lego_blocks/units/tableChartBlock'
import { cn } from '@/lib/utils'

/** The amounts' own room at the left of each chart; names under a pair of X columns line up with it. */
const AXIS_WIDTH = 56
const short = (words: string) => (words.length > 16 ? `${words.slice(0, 15)}…` : words)
const colours = CHART_SERIES_COLORS_BLOCK

/** All a table's chart is drawn from. */
export interface TableChartDrawnBlock<T> {
  x: Array<TableChartFieldBlock<T>>
  y: Array<TableChartMeasureBlock<T>>
  split: TableChartFieldBlock<T> | null
  choice: TableChartChoiceBlock
  data: ReturnType<typeof tableChartDataBlock<T>>
  isTime: boolean
  isNarrow: boolean
  /** The colours that are switched off. */
  off: ReadonlySet<string>
  /** The colour the pointer is on in the legend: the others step back. */
  lit: string | null
  /** Room left over beside the choices, shared by the plots. */
  spare: number
  labelOf: (bar: TableChartBarBlock) => string
  showRows: (bar: TableChartBarBlock) => void
}

const inUseOf = <T,>({ data, off }: TableChartDrawnBlock<T>) => data.series.flatMap((one, at) => (off.has(one.key) ? [] : [{ ...one, at }]))

/** Under the pointer: what one bar is made of. */
function BarFacts<T>({ chart, bar, measure, at }: { chart: TableChartDrawnBlock<T>; bar: TableChartBarBlock; measure: TableChartMeasureBlock<T>; at: number }) {
  const { split, choice, labelOf } = chart
  const inUse = inUseOf(chart)
  const parts = split ? inUse.map(one => ({ ...one, value: bar.values[at][one.at] })).filter((one): one is typeof one & { value: number } => one.value !== null && one.value !== 0).reverse() : []
  const hasTotal = !split || !(choice.how === 'average' && measure.of)
  return (
    <div className="min-w-[140px] tabular-nums">
      <p className="mb-1 font-medium">{labelOf(bar)}</p>
      {parts.map(one => (
        <p key={one.key} className="flex items-center gap-2 text-muted-foreground">
          <i aria-hidden className="h-2.5 w-2.5 rounded-[3px] dark:hidden" style={{ background: colours.light[one.at] }} />
          <i aria-hidden className="hidden h-2.5 w-2.5 rounded-[3px] dark:block" style={{ background: colours.dark[one.at] }} />
          {one.label}<span className="ml-auto pl-4 text-foreground">{measure.say(one.value)}{choice.kind === 'share' && bar.totals[at] ? ` (${Math.round(one.value / bar.totals[at]! * 100)}%)` : ''}</span>
        </p>
      ))}
      {hasTotal && <p className="flex pt-0.5 font-semibold">{split ? 'Total' : measure.name}<span className="ml-auto pl-4">{sayTableChartTotalBlock(measure, bar.totals[at])}</span></p>}
    </div>
  )
}

/** One measure's bars, lines or areas. */
function Plot<T>({ chart, measure, at, height, isTilted, hasFew }: { chart: TableChartDrawnBlock<T>; measure: TableChartMeasureBlock<T>; at: number; height: number; isTilted: boolean; hasFew: boolean }) {
  const { x, y, choice, data, lit, showRows } = chart
  const inUse = inUseOf(chart)
  const bars = new Map(data.bars.map(bar => [bar.id, bar]))
  const isPiled = choice.kind === 'stack' || choice.kind === 'share' || choice.kind === 'area'
  const isLast = at === y.length - 1
  const shareOf = (bar: TableChartBarBlock, value: number | null) => (choice.kind === 'share' ? (bar.totals[at] ? (value ?? 0) / bar.totals[at]! * 100 : 0) : value)
  const points: ChartRowBlock[] = data.bars.map(bar => ({ id: bar.id, ...Object.fromEntries(inUse.map(one => [`s${one.at}`, shareOf(bar, bar.values[at][one.at])])) }))
  // An area stands on the ones below it: the sums are piled here, the largest drawn first.
  const isArea = choice.kind === 'area'
  if (isArea) data.bars.forEach((bar, index) => { let below = 0; for (const one of inUse) { below += bar.values[at][one.at] ?? 0; points[index][`s${one.at}`] = below } })
  const series = inUse.map((one, order): ChartSeriesBlock => ({
    key: `s${one.at}`,
    label: one.label || measure.name,
    color: { light: colours.light[one.at], dark: colours.dark[one.at] },
    draw: choice.kind === 'line' ? 'line' : isArea ? 'area' : 'bar',
    shape: 'straight',
    solid: isPiled,
    stack: isPiled && !isArea ? 'all' : undefined,
    round: isPiled && order < inUse.length - 1 ? 'none' : 'top',
    opacity: lit !== null && lit !== one.key ? 0.2 : undefined,
  }))
  // Pinned to the bar's own place: a label hung on one part of a stack goes astray where that part is empty.
  const totals = hasFew && choice.kind === 'stack' && !data.hasNegative
    ? data.bars.flatMap((bar): ChartMarkBlock[] => (bar.totals[at] ? [{ kind: 'dot', key: bar.id, x: bar.id, y: bar.totals[at]!, size: 0, label: measure.say(bar.totals[at]!) }] : [])) : undefined
  const axis = (value: number) => (choice.kind === 'share' ? `${Math.round(value)}%` : value.toLocaleString(undefined, { notation: Math.abs(value) >= 10_000 ? 'compact' : 'standard', maximumFractionDigits: chartFineDecimalsBlock(value, Math.abs(value) < 100 ? 2 : 1) }))
  return (
    <div>
      {y.length > 1 && <h4 className="mt-3 text-body font-semibold">{measure.name}</h4>}
      <ChartBlock
        bare
        grid
        kind="bar"
        data={points}
        xKey="id"
        series={isArea ? [...series].reverse() : series}
        height={height + (isLast ? (isTilted ? 70 : 22) : 0)}
        formatX={(id) => { const bar = bars.get(String(id)); return bar ? short(tableChartNameBlock(x[x.length - 1], bar.parts[x.length - 1])) : '' }}
        x={{ hide: !isLast, tilt: isTilted, minGap: 6 }}
        y={{ format: axis, width: AXIS_WIDTH, domain: choice.kind === 'share' ? [0, 100] : [low => Math.min(0, low), 'auto'] }}
        marks={totals}
        bars={{ maxWidth: 56 }}
        onPick={(row) => { const bar = bars.get(String(row.id)); if (bar) showRows(bar) }}
        tooltip={(row) => {
          const bar = bars.get(String(row.id))
          if (!bar) return null
          return <BarFacts chart={chart} bar={bar} measure={measure} at={at} />
        }}
      />
    </div>
  )
}

/** The plots, one for each amount, and under a pair of X columns the first one's names. */
export function TableChartPlotsBlock<T>({ chart }: { chart: TableChartDrawnBlock<T> }) {
  const { x, y, data, isTime, isNarrow, spare, labelOf } = chart
  const hasFew = data.bars.length <= (isNarrow ? 6 : 14)
  const isTilted = !isTime && (data.bars.length > (isNarrow ? 5 : 12) || (data.bars.length > (isNarrow ? 3 : 6) && data.bars.some(bar => labelOf(bar).length > (isNarrow ? 10 : 14))))
  const plotHeight = (y.length === 1 ? (isNarrow ? 260 : 400) : y.length === 2 ? (isNarrow ? 180 : 220) : 150) + Math.floor(spare / y.length)

  // Two X columns: the first one's names, each under its own bars.
  const runs: Array<{ value: string; count: number }> = []
  if (x.length > 1) for (const bar of data.bars) { const last = runs[runs.length - 1]; if (last?.value === bar.parts[0]) last.count += 1; else runs.push({ value: bar.parts[0], count: 1 }) }

  return (
    <>
      {y.map((measure, at) => <Plot key={measure.key} chart={chart} measure={measure} at={at} height={plotHeight} isTilted={isTilted} hasFew={hasFew} />)}
      {runs.length > 0 && (
        <div className="flex text-label font-semibold" style={{ marginLeft: AXIS_WIDTH, marginRight: 8 }}>
          {runs.map((run, at) => <span key={run.value} className={cn('min-w-0 truncate px-1 pt-1 text-center', at > 0 && 'border-l border-border')} style={{ flex: run.count }}>{tableChartNameBlock(x[0], run.value)}</span>)}
        </div>
      )}
    </>
  )
}
