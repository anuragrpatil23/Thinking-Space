import { useMemo, useState } from 'react'
import { ScienceDotMarkBlock, ScienceNeedleBlock, scienceNumberBlock, SciencePillBlock, sciencePillWidthBlock } from '@/components/lego_blocks/units/ui/ScienceAxesBlock'
import type { ScienceManyBlock as Props } from '@/components/lego_blocks/units/ui/scienceChartTypesBlock'
import { chartBandBlock, chartCurveBlock } from '@/services/lego_blocks/units/chartCurveBlock'
import { chartNamesShortBlock, chartWordsWidthBlock } from '@/services/lego_blocks/units/chartNamesBlock'
import { chartDecimalsBlock, chartScaleBlock } from '@/services/lego_blocks/units/chartScaleBlock'
import { scienceDrawnLinesBlock, scienceLineHuesBlock, sciencePlacesBlock } from '@/services/lego_blocks/units/scienceReadBlock'
import { scienceWholeXBlock } from '@/components/lego_blocks/units/ui/ScienceLinesBlock'

const LEFT = 40
const TOP = 70
const UNDER = 28

/** Many small charts with the same lines, on one scale unless each is asked to have its own. The pointer reads all of them at the same place. */
export function ScienceManyPictureBlock({ width, isNarrow, props, isOwn, onOpen }: { width: number; isNarrow: boolean; props: Props; isOwn: boolean; onOpen: (name: string) => void }) {
  const { charts, x: xAxis, y: yAxis } = props
  /** What is pointed at: a value on the axis, since each chart may begin and end elsewhere. */
  const [at, setAt] = useState<{ chart: number; value: number } | null>(null)
  const [focus, setFocus] = useState<string | null>(null)
  const cells = useMemo(() => charts.map((chart) => { const places = sciencePlacesBlock(chart.lines); return { chart, places, lines: scienceDrawnLinesBlock(chart.lines, places, 0, false), hues: scienceLineHuesBlock(chart.lines) } }), [charts])
  const columns = isNarrow ? 2 : Math.min(charts.length, width > 760 ? 4 : 3)
  const gapX = 26
  const wide = (width - LEFT - 4 - gapX * (columns - 1)) / columns
  const say = (value: number) => yAxis.format?.(value) ?? scienceNumberBlock(value, 2)
  // Beside the amount, or, where it is too long for that in one of them, on a line of its own in all: they stay level
  const noteLine = cells.some(({ chart, lines }) => chart.note && lines.length === 1 && 19 + Math.max(...lines[0].amounts.map(amount => (amount ? chartWordsWidthBlock(say(amount.value), 12) : 0))) + chartWordsWidthBlock(chart.note, 11.5) > wide + 6) ? 15 : 0
  const [gapY, tall] = [26 + UNDER + noteLine, isNarrow ? 84 : 120]
  const rows = Math.ceil(charts.length / columns)
  const height = TOP + noteLine + rows * (tall + gapY) - gapY + 54
  const all = cells.flatMap(cell => cell.lines.flatMap(line => line.amounts.flatMap(amount => (amount ? [amount.low, amount.high] : []))))
  const shared: [number, number] = yAxis.range ? [yAxis.range[0], yAxis.range[1]] : [Math.min(...all), Math.max(...all)]
  const placed = cells.map((cell, one) => {
    const [left, top] = [LEFT + (one % columns) * (wide + gapX), TOP + noteLine + Math.floor(one / columns) * (tall + gapY)]
    const own = cell.lines.flatMap(line => line.amounts.flatMap(amount => (amount ? [amount.low, amount.high] : [])))
    const y = chartScaleBlock(isOwn ? [Math.min(...own), Math.max(...own)] : shared, [top + tall, top])
    const x = chartScaleBlock(scienceWholeXBlock(cell.places, false, xAxis.range), [left + 4, left + wide])
    return { ...cell, left, top, x, y }
  })
  const shown = chartNamesShortBlock(charts.map(chart => chart.name), wide + 6, 13)
  const sayX = (value: number) => xAxis.format?.(value) ?? value.toLocaleString('en-US', { maximumSignificantDigits: 6 })
  const names = charts[0]?.lines.map(line => line.name) ?? []
  const hues = scienceLineHuesBlock(charts[0]?.lines ?? [])
  let nameX = yAxis.name.length * 7 + 24
  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role="group"
      aria-label={`${props.title ?? yAxis.name}. ${charts.length} small charts: ${charts.map(chart => chart.name).join(', ')}.`}
      style={{ touchAction: 'pan-y' }}
      onPointerLeave={() => setAt(null)}
      onPointerMove={(event) => {
        const own = event.currentTarget.getBoundingClientRect()
        const [px, py] = [event.clientX - own.left, event.clientY - own.top]
        const chart = placed.findIndex(cell => px >= cell.left - 8 && px <= cell.left + wide + 6 && py >= cell.top - 40 - noteLine && py <= cell.top + tall + 12)
        if (chart < 0) { if (at) setAt(null); return }
        const { places, x } = placed[chart]
        const value = places.reduce((near, one) => (Math.abs(x(one) - px) < Math.abs(x(near) - px) ? one : near), places[0])
        if (at?.chart !== chart || at.value !== value) setAt({ chart, value })
      }}
    >
      <text className="science-name" x={0} y={10}>{yAxis.name}</text>
      {/* One line in each says what it is over it already */}
      {names.length > 1 && names.map((name, one) => {
        const x = nameX
        nameX += name.length * 7.4 + 38
        return (
          <g key={name} className="science-press science-fades" role="button" tabIndex={0} aria-pressed={focus === name} aria-label={name} style={{ opacity: focus === null || focus === name ? 1 : 0.5 }} onClick={() => setFocus(was => (was === name ? null : name))} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setFocus(was => (was === name ? null : name)) } }}>
            <rect className="science-wash" x={x - 8} y={-6} width={name.length * 7.4 + 34} height={24} rx={7} />
            <circle cx={x + 5} cy={6} r={4.5} style={{ fill: hues[one].color }} />
            <text className="science-key" x={x + 16} y={10} style={{ fontSize: 12.5 }}>{name}</text>
          </g>
        )
      })}
      {placed.map(({ chart, places, lines, hues: own, left, top, x, y }, one) => {
        const round = y.round(isOwn ? 4 : 2)
        const decimals = chartDecimalsBlock(round)
        const isLast = one + columns >= charts.length
        // Read at the foot of the column, where the amounts are.
        const isRead = at !== null && isLast && at.chart % columns === one % columns
        // On whole places another year is another amount: a chart without this one says so. Between them the nearest is meant.
        const read = !at ? places.length - 1 : xAxis.isWhole ? places.indexOf(at.value) : places.reduce((near, value, index) => (Math.abs(value - at.value) < Math.abs(places[near] - at.value) ? index : near), 0)
        const readAt = at && read < 0 ? at.value : places[read]
        const ends = scienceWholeXBlock(places, false, xAxis.range)
        const across = xAxis.isWhole ? [...new Set(ends)] : x.round(2)
        // The first stands to the right of its mark and the last to the left: in a small chart they would meet
        const wordsWide = (at: number) => chartWordsWidthBlock(sayX(across[at]), 11.5)
        const hasPlace = (at: number) => at === 0 || x(across[at]) - x(across[0]) > wordsWide(0) + wordsWide(at) * (at === across.length - 1 ? 1 : 0.5) + 8
        // The first word begins at its mark and the last ends there: each is measured where it stands
        const isUnderPill = (place: number) => {
          const [wide, half] = [wordsWide(place), sciencePillWidthBlock(sayX(readAt)) / 2 + 4]
          const from = x(across[place]) - (place === 0 ? 0 : place === across.length - 1 ? wide : wide / 2)
          return from < x(readAt) + half && from + wide > x(readAt) - half
        }
        return (
          <g key={chart.name} className="science-press" role="button" tabIndex={0} aria-label={`${chart.name}: open it large`} onClick={() => onOpen(chart.name)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onOpen(chart.name) } }}>
            <rect className="science-wash" x={left - 8} y={top - 40 - noteLine} width={wide + 14} height={tall + 52 + noteLine} rx={9} />
            <text className="science-key" x={left} y={top - 22 - noteLine} style={{ fontSize: 12.5 }}>{shown[one] !== chart.name && <title>{chart.name}</title>}{shown[one]}</text>
            {lines.map((line, place) => (
              <g key={line.line.name}>
                <circle cx={left + 4 + place * (isNarrow ? 46 : 52)} cy={top - 11 - noteLine} r={3} style={{ fill: own[place].color }} />
                <text x={left + 11 + place * (isNarrow ? 46 : 52)} y={top - 7 - noteLine} style={{ fill: 'var(--science-ink)' }}>{line.amounts[read] ? say(line.amounts[read]!.value) : '–'}</text>
              </g>
            ))}
            {chart.note && lines.length === 1 && <text className="science-number" x={left + (noteLine ? 11 : 19 + chartWordsWidthBlock(lines[0].amounts[read] ? say(lines[0].amounts[read]!.value) : '–', 12))} y={top - 7}>{chart.note}</text>}
            <path className="science-hair" d={round.map(value => `M${left - 2} ${y(value).toFixed(1)}H${left + wide + 4}`).join('')} />
            {(one % columns === 0 || isOwn) && round.map(value => <text key={value} className="science-number" x={left - 9} y={y(value) + 4} textAnchor="end">{yAxis.format?.(value) ?? scienceNumberBlock(value, decimals)}</text>)}
            {across.map((value, place) => (
              <g key={value}>
                <path className="science-mark science-mark-strong" d={`M${x(value)} ${top + tall + 9}v5`} />
                {isLast && hasPlace(place) && !(isRead && isUnderPill(place)) && <text className="science-number" x={x(value)} y={top + tall + 30} textAnchor={place === 0 ? 'start' : place === across.length - 1 ? 'end' : 'middle'}>{sayX(value)}</text>}
              </g>
            ))}
            {lines.map((line, place) => {
              const joined = places.map((_, each) => each).filter(each => line.amounts[each] && !line.points[each]!.apart)
              const xs = joined.map(each => x(places[each]))
              const ys = (pick: 'value' | 'low' | 'high') => joined.map(each => y(line.amounts[each]![pick]))
              return (
                <g key={line.line.name} className="science-fades" style={{ opacity: focus === null || focus === line.line.name ? 1 : 0.15 }}>
                  <path d={chartBandBlock(xs, ys('high'), ys('low'))} style={{ fill: own[place].color, opacity: 'var(--science-wash)' }} />
                  <path className="science-line" d={chartCurveBlock(xs, ys('value'))} style={{ stroke: own[place].color, strokeWidth: line.line.isBaseline ? 1.6 : 2, strokeDasharray: own[place].dash }} />
                  {/* One amount alone makes no line */}
                  {joined.length === 1 && <ScienceDotMarkBlock x={xs[0]} y={ys('value')[0]} color={own[place].color} size={3.5} />}
                  {line.points.map((point, each) => point?.apart && line.amounts[each] && <ScienceDotMarkBlock key={each} x={x(places[each])} y={y(line.amounts[each]!.value)} color={own[place].color} size={3.5} isHollow />)}
                </g>
              )
            })}
            {at && (
              <g pointerEvents="none">
                <ScienceNeedleBlock x={x(readAt)} top={top - 2} bottom={top + tall + 4} />
                {lines.map((line, place) => line.amounts[read] && <ScienceDotMarkBlock key={line.line.name} x={x(places[read])} y={y(line.amounts[read]!.value)} color={own[place].color} size={3.5} isHollow={Boolean(line.points[read]?.apart)} />)}
                {isRead && <SciencePillBlock x={x(readAt)} y={top + tall + 26} words={sayX(readAt)} />}
              </g>
            )}
          </g>
        )
      })}
      <text className="science-name" x={width - 4} y={height - 4} textAnchor="end">{xAxis.name}{xAxis.unit && <tspan dx={6}>{xAxis.unit}</tspan>}</text>
    </svg>
  )
}
