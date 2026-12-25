import { useMemo } from 'react'
import { ScienceChartBlock } from '@/components/lego_blocks/units/ui/ScienceChartBlock'
import { TableChartRowPlotsBlock } from '@/components/lego_blocks/units/ui/TableChartRowPlotsBlock'
import type { ScienceTimeLineBlock } from '@/components/lego_blocks/units/ui/scienceChartTypesBlock'
import { chartPieceLineBlock } from '@/services/lego_blocks/units/chartPaletteBlock'
import { chartFineDecimalsBlock } from '@/services/lego_blocks/units/chartScaleBlock'
import {
  sayTableChartOthersBlock,
  sayTableChartTotalBlock,
  TABLE_CHART_OTHERS_BLOCK,
  tableChartBarNamesBlock,
  tableChartColourBlock,
  type TableChartBarBlock,
  type TableChartChoiceBlock,
  type TableChartFieldBlock,
  type TableChartMeasureBlock,
  type tableChartDataBlock,
} from '@/services/lego_blocks/units/tableChartBlock'


/** All a table's chart is drawn from. */
export interface TableChartDrawnBlock<T> {
  rows: readonly T[]
  /** The column that names a row. */
  name?: TableChartFieldBlock<T>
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
  showRow: (row: T, label: string) => void
  axisWords: (value: number) => string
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

export const tableChartAxisWordsBlock = (value: number) => value.toLocaleString(undefined, { notation: Math.abs(value) >= 10_000 ? 'compact' : 'standard', maximumFractionDigits: chartFineDecimalsBlock(value, Math.abs(value) < 100 ? 2 : 1) })

const monthAt = (month: string) => Date.parse(`${month}-01T12:00:00Z`)
const monthOf = (at: number) => new Date(at).toISOString().slice(0, 7)

/** One measure's lines or areas, over the months. */
function TimePlot<T>({ chart, measure, at, tall }: { chart: TableChartDrawnBlock<T>; measure: TableChartMeasureBlock<T>; at: number; tall: number }) {
  const { y, choice, data, off, lit, showRows } = chart
  const { bars, series } = data
  const isArea = choice.kind === 'area'
  const byMonth = useMemo(() => new Map(bars.filter(bar => bar.parts[0]).map(bar => [bar.parts[0], bar])), [bars])
  const lines = useMemo(() => {
    const inUse = series.flatMap((one, place) => (off.has(one.key) ? [] : [{ ...one, place }]))
    const below = new Map<string, number>()
    const drawn = inUse.map((one): ScienceTimeLineBlock => ({
      key: one.key,
      name: one.label || measure.name,
      color: isArea ? tableChartColourBlock(one.key, one.place) : chartPieceLineBlock(one.place, one.key === TABLE_CHART_OTHERS_BLOCK),
      look: isArea ? 'area' : 'line',
      points: [...byMonth].map(([month, bar]) => {
        const value = bar.values[at][one.place]
        if (!isArea) return { at: monthAt(month), value }
        // An area stands on the ones below it: the sums are piled here, the largest drawn first.
        below.set(month, (below.get(month) ?? 0) + (value ?? 0))
        return { at: monthAt(month), value: below.get(month)! }
      }),
    }))
    return isArea ? drawn.reverse() : drawn
  }, [series, off, byMonth, at, isArea, measure.name])
  const ends = useMemo((): [number, number] => {
    const all = lines.flatMap(line => line.points.flatMap(point => (point.value === null ? [] : [point.value])))
    const [low, high] = [Math.min(0, ...all), Math.max(0, ...all)]
    return [low, high + ((high - low) || 1) * 0.05]
  }, [lines])
  const undated = bars.find(bar => !bar.parts[0])
  return (
    <div>
      <ScienceChartBlock
        bare
        kind="time"
        className={at > 0 ? 'mt-5' : 'mt-3'}
        title={measure.name}
        y={{ name: y.length > 1 ? measure.name : '', range: ends, format: tableChartAxisWordsBlock }}
        lines={lines}
        tall={tall}
        lit={lit}
        onPick={(day) => { const bar = byMonth.get(monthOf(day)); if (bar) showRows(bar) }}
        tip={(day) => { const bar = byMonth.get(monthOf(day)); return bar ? <BarFacts chart={chart} bar={bar} measure={measure} at={at} /> : null }}
      />
      {undated && <p className="mt-1 text-label text-muted-foreground">Without a date, not drawn: {sayTableChartTotalBlock(measure, undated.totals[at])}</p>}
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
      measure={{ name: measure.name, format: tableChartAxisWordsBlock, isWhole: isWhole[at] }}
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
  if (choice.kind === 'many' || choice.kind === 'dots' || choice.kind === 'spread') return <TableChartRowPlotsBlock chart={chart} />
  const isBars = choice.kind !== 'line' && choice.kind !== 'area'
  const plotHeight = (y.length === 1 ? (isNarrow ? 260 : 400) : y.length === 2 ? (isNarrow ? 180 : 220) : 150) + Math.floor(spare / y.length)
  return <>{y.map((measure, at) => (isBars ? <BarsPlot key={measure.key} chart={chart} measure={measure} at={at} tall={Math.max(110, plotHeight - 80)} /> : <TimePlot key={measure.key} chart={chart} measure={measure} at={at} tall={plotHeight} />))}</>
}
