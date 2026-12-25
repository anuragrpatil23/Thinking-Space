import { useMemo } from 'react'
import { useDarkModeClassBlock } from '@/components/lego_blocks/hooks/shared/useDarkModeClassBlock'
import { ScienceChartBlock } from '@/components/lego_blocks/units/ui/ScienceChartBlock'
import type { TableChartDrawnBlock } from '@/components/lego_blocks/units/ui/TableChartPlotsBlock'
import { chartColorBlock, chartPieceLineBlock } from '@/services/lego_blocks/units/chartPaletteBlock'
import { formatTabMonthBlock } from '@/services/lego_blocks/units/tabFormatBlock'
import { chartFitBlock } from '@/services/lego_blocks/units/chartStatsBlock'
import { sayTableChartTotalBlock, TABLE_CHART_OTHERS_BLOCK, type TableChartMeasureBlock } from '@/services/lego_blocks/units/tableChartBlock'
import { tableChartDotsBlock, tableChartSpreadBlock } from '@/services/lego_blocks/units/tableChartRowsBlock'

const Said = ({ children }: { children: string }) => <p className="mt-2 text-label text-muted-foreground">{children}</p>

/** A dot for each row, by its two amounts: the first along the bottom. */
function Dots<T>({ chart }: { chart: TableChartDrawnBlock<T> }) {
  const { rows, y: [x, y], name, split, data: { series }, off, axisWords, showRow } = chart
  const { hostRef, isDark } = useDarkModeClassBlock<HTMLDivElement>()
  const dots = useMemo(() => tableChartDotsBlock({ rows, x, y, name, split, series, off }), [rows, x, y, name, split, series, off])
  const drawn = useMemo(() => dots.map(({ key, name: said, group, x: across, y: up }) => ({ key, name: said, group, x: across, y: up })), [dots])
  const hues = useMemo(() => Object.fromEntries(series.map((one, at) => [one.key, chartColorBlock(chartPieceLineBlock(at, one.key === TABLE_CHART_OTHERS_BLOCK), isDark)])), [series, isDark])
  const without = rows.length - dots.length
  const hasLine = useMemo(() => chartFitBlock(dots, false) !== null, [dots])
  return (
    <div ref={hostRef}>
      <ScienceChartBlock bare kind="relation" x={{ name: x.name, format: axisWords }} y={{ name: y.name, format: axisWords }} dots={drawn} hues={hues} legend={false} onPick={(dot) => { const found = dots.find(one => one.key === dot.key); if (found) showRow(found.row, found.name) }} />
      <Said>{`A dot for each row.${hasLine ? ' Line: least squares over all of them; the band is its 95% interval.' : ''}${without > 0 && off.size === 0 ? ` Left out, without both amounts: ${without.toLocaleString('en-US')}.` : ''}`}</Said>
    </div>
  )
}

/** How the values of the amount are spread, for each value of the column along the bottom. */
function Spread<T>({ chart }: { chart: TableChartDrawnBlock<T> }) {
  const { rows, x, y: [measure], rowWord, axisWords } = chart
  const { groups, left, without } = useMemo(() => tableChartSpreadBlock(rows, measure, x[0], rowWord), [rows, measure, x, rowWord])
  return (
    <>
      <ScienceChartBlock bare kind="spread" measure={{ name: measure.name, format: axisWords }} groups={groups} />
      <Said>{`Shape: where the values gather. Thick line: the middle half of them; its dot: the middle one.${left > 0 ? ` The ${groups.length} with the most values; ${left.toLocaleString('en-US')} more are left out.` : ''}${without > 0 ? ` Without an amount, not drawn: ${without.toLocaleString('en-US')}.` : ''}`}</Said>
    </>
  )
}

const monthNumber = (month: string) => { const [year, one] = month.split('-').map(Number); return year * 12 + one - 1 }
/** "Nov 2026": with its year, for the months can be of several. */
const monthWords = (at: number) => {
  if (!Number.isInteger(at)) return ''
  const year = String(Math.floor(at / 12)).padStart(4, '0')
  return `${formatTabMonthBlock(`${year}-${String((at % 12) + 1).padStart(2, '0')}-01`, true)} ${year}`
}

/** The lines of the split, each in a small chart of its own, all on one scale. */
function Many<T>({ chart, measure, at }: { chart: TableChartDrawnBlock<T>; measure: TableChartMeasureBlock<T>; at: number }) {
  const { data: { bars, series }, off, axisWords } = chart
  const { hostRef, isDark } = useDarkModeClassBlock<HTMLDivElement>()
  const charts = useMemo(() => {
    const months = bars.filter(bar => bar.parts[0])
    return series.flatMap((one, place) => (off.has(one.key) ? [] : [{
      name: one.label,
      lines: [{ name: one.label, hue: { color: chartColorBlock(chartPieceLineBlock(place, one.key === TABLE_CHART_OTHERS_BLOCK), isDark) }, points: months.flatMap((bar) => { const value = bar.values[at][place]; return value === null ? [] : [{ x: monthNumber(bar.parts[0]), value }] }) }],
    }])).filter(one => one.lines[0].points.length > 0)
  }, [bars, series, off, at, isDark])
  const undated = bars.find(bar => !bar.parts[0])
  const all = charts.flatMap(one => one.lines[0].points.map(point => point.x))
  return (
    <div ref={hostRef} className={at > 0 ? 'mt-5' : undefined}>
      <ScienceChartBlock bare kind="many" x={{ name: '', isWhole: true, range: [Math.min(...all), Math.max(...all)], format: monthWords }} y={{ name: measure.name, format: axisWords }} charts={charts} />
      {undated && <Said>{`Without a date, not drawn: ${sayTableChartTotalBlock(measure, undated.totals[at])}`}</Said>}
    </div>
  )
}

/** The plots of a table's chart that are not bars or lines over the months. */
export function TableChartRowPlotsBlock<T>({ chart }: { chart: TableChartDrawnBlock<T> }) {
  if (chart.choice.kind === 'dots') return <Dots chart={chart} />
  if (chart.choice.kind === 'spread') return <Spread chart={chart} />
  return <>{chart.y.map((measure, at) => <Many key={measure.key} chart={chart} measure={measure} at={at} />)}</>
}
