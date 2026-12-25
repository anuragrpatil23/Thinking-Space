import { useMemo } from 'react'
import { ChartBlock, type ChartRowBlock, type ChartSeriesBlock } from '@/components/lego_blocks/units/ui/ChartBlock'
import { ScienceChartBlock } from '@/components/lego_blocks/units/ui/ScienceChartBlock'
import { chartPieceLineBlock } from '@/services/lego_blocks/units/chartPaletteBlock'
import { chartFineDecimalsBlock } from '@/services/lego_blocks/units/chartScaleBlock'
import {
  sayTableChartOthersBlock,
  sayTableChartTotalBlock,
  TABLE_CHART_OTHERS_BLOCK,
  tableChartBarNamesBlock,
  tableChartColourBlock,
  tableChartNameBlock,
  type TableChartBarBlock,
  type TableChartChoiceBlock,
  type TableChartFieldBlock,
  type TableChartMeasureBlock,
  type tableChartDataBlock,
} from '@/services/lego_blocks/units/tableChartBlock'

/** The amounts' own room at the left of each chart; names under a pair of X columns line up with it. */
const AXIS_WIDTH = 56
const short = (words: string) => (words.length > 16 ? `${words.slice(0, 15)}…` : words)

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
  rowWord: string
  /** The bar of the others was pressed: all of them. */
  showAll: () => void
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
          <i aria-hidden className="h-2.5 w-2.5 rounded-[3px] dark:hidden" style={{ background: tableChartColourBlock(one.key, one.at).light }} />
          <i aria-hidden className="hidden h-2.5 w-2.5 rounded-[3px] dark:block" style={{ background: tableChartColourBlock(one.key, one.at).dark }} />
          {one.label}<span className="ml-auto pl-4 text-foreground">{measure.say(one.value)}{choice.kind === 'share' && bar.totals[at] ? ` (${Math.round(one.value / bar.totals[at]! * 100)}%)` : ''}</span>
        </p>
      ))}
      {hasTotal && <p className="flex pt-0.5 font-semibold">{split ? 'Total' : measure.name}<span className="ml-auto pl-4">{sayTableChartTotalBlock(measure, bar.totals[at])}</span></p>}
    </div>
  )
}

const axisWords = (value: number) => value.toLocaleString(undefined, { notation: Math.abs(value) >= 10_000 ? 'compact' : 'standard', maximumFractionDigits: chartFineDecimalsBlock(value, Math.abs(value) < 100 ? 2 : 1) })

/** One measure's lines or areas, over the months. */
function TimePlot<T>({ chart, measure, at, height }: { chart: TableChartDrawnBlock<T>; measure: TableChartMeasureBlock<T>; at: number; height: number }) {
  const { x, y, choice, data, lit, showRows } = chart
  const inUse = inUseOf(chart)
  const bars = new Map(data.bars.map(bar => [bar.id, bar]))
  const isLast = at === y.length - 1
  const points: ChartRowBlock[] = data.bars.map(bar => ({ id: bar.id, ...Object.fromEntries(inUse.map(one => [`s${one.at}`, bar.values[at][one.at]])) }))
  // An area stands on the ones below it: the sums are piled here, the largest drawn first.
  const isArea = choice.kind === 'area'
  if (isArea) data.bars.forEach((bar, index) => { let below = 0; for (const one of inUse) { below += bar.values[at][one.at] ?? 0; points[index][`s${one.at}`] = below } })
  const series = inUse.map((one): ChartSeriesBlock => ({
    key: `s${one.at}`,
    label: one.label || measure.name,
    color: isArea ? tableChartColourBlock(one.key, one.at) : chartPieceLineBlock(one.at, one.key === TABLE_CHART_OTHERS_BLOCK),
    draw: isArea ? 'area' : 'line',
    shape: 'straight',
    solid: isArea,
    opacity: lit !== null && lit !== one.key ? 0.2 : undefined,
  }))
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
        height={height + (isLast ? 22 : 0)}
        formatX={(id) => { const bar = bars.get(String(id)); return bar ? short(tableChartNameBlock(x[x.length - 1], bar.parts[x.length - 1])) : '' }}
        x={{ hide: !isLast, minGap: 6 }}
        y={{ format: axisWords, width: AXIS_WIDTH, domain: [low => Math.min(0, low), 'auto'] }}
        onPick={(row) => { const bar = bars.get(String(row.id)); if (bar) showRows(bar) }}
        tooltip={(row) => {
          const bar = bars.get(String(row.id))
          return bar ? <BarFacts chart={chart} bar={bar} measure={measure} at={at} /> : null
        }}
      />
    </div>
  )
}

/** One measure's bars, on the scientific chart: it decides whether they stand or lie. */
function BarsPlot<T>({ chart, measure, at, tall }: { chart: TableChartDrawnBlock<T>; measure: TableChartMeasureBlock<T>; at: number; tall: number }) {
  const { x, split, choice, data, isTime, off, lit, rowWord, showRows, showAll } = chart
  const { bars, rest, left, series, isWhole } = data
  const rows = useMemo(() => {
    const names = tableChartBarNamesBlock(bars, x, rowWord)
    const inUse = series.flatMap((one, place) => (off.has(one.key) ? [] : [place]))
    // Averages of the colours do not add up to one: no total is said then.
    const total = (bar: TableChartBarBlock) => (split && choice.how === 'average' && measure.of ? null : bar.totals[at])
    const row = (bar: TableChartBarBlock) => ({ key: bar.id, values: inUse.map(place => bar.values[at][place]), total: total(bar) })
    return [
      ...bars.map(bar => ({ ...row(bar), ...names.get(bar.id)! })),
      ...(rest ? [{ ...row(rest), name: sayTableChartOthersBlock(left), group: x.length > 1 ? 'The rest' : undefined, more: 'show all', isRest: true }] : []),
    ]
  }, [bars, rest, left, series, off, x, at, split, choice.how, measure, rowWord])
  const colours = useMemo(() => series.flatMap((one, place) => (off.has(one.key) ? [] : [{ key: one.key, name: one.label || measure.name, color: tableChartColourBlock(one.key, place), isQuiet: one.key === TABLE_CHART_OTHERS_BLOCK }])), [series, off, measure])
  const byKey = useMemo(() => new Map(bars.map(bar => [bar.id, bar])), [bars])
  return (
    <ScienceChartBlock
      bare
      kind="bars"
      className={at > 0 ? 'mt-5' : 'mt-3'}
      measure={{ name: measure.name, format: axisWords, isWhole: isWhole[at] }}
      say={measure.say}
      series={colours}
      rows={rows}
      layout={choice.kind === 'side' || choice.kind === 'share' ? choice.kind : 'stack'}
      isTime={isTime}
      rowWord={x[x.length - 1].name}
      tall={tall}
      legend={false}
      lit={lit}
      onPick={(row) => { if (row.isRest) return showAll(); const bar = byKey.get(row.key); if (bar) showRows(bar) }}
    />
  )
}

/** The plots, one for each amount. */
export function TableChartPlotsBlock<T>({ chart }: { chart: TableChartDrawnBlock<T> }) {
  const { y, choice, isNarrow, spare } = chart
  const isBars = choice.kind !== 'line' && choice.kind !== 'area'
  const plotHeight = (y.length === 1 ? (isNarrow ? 260 : 400) : y.length === 2 ? (isNarrow ? 180 : 220) : 150) + Math.floor(spare / y.length)
  return <>{y.map((measure, at) => (isBars ? <BarsPlot key={measure.key} chart={chart} measure={measure} at={at} tall={Math.max(110, plotHeight - 80)} /> : <TimePlot key={measure.key} chart={chart} measure={measure} at={at} height={plotHeight} />))}</>
}
