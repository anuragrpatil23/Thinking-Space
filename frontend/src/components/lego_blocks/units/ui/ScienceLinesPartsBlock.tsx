import { memo, useMemo, type ReactNode } from 'react'
import { chartNamesShortBlock } from '@/services/lego_blocks/units/chartNamesBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { ScienceDotMarkBlock, scienceNumberBlock } from '@/components/lego_blocks/units/ui/ScienceAxesBlock'
import type { SciencePointerNowBlock } from '@/components/lego_blocks/hooks/units/useSciencePointerBlock'
import { SciencePointedBlock } from '@/components/lego_blocks/units/ui/SciencePointedBlock'
import { scienceTimeInTheWayBlock } from '@/services/lego_blocks/units/scienceTimeReadBlock'
import { ScienceTipBlock } from '@/components/lego_blocks/units/ui/ScienceFrameBlock'
import type { ScienceLineBlock, ScienceLinesBlock } from '@/components/lego_blocks/units/ui/scienceChartTypesBlock'
import { chartBandBlock, chartCrowdsBlock, chartCurveBlock, chartNamesApartBlock } from '@/services/lego_blocks/units/chartCurveBlock'
import type { ChartScaleBlock } from '@/services/lego_blocks/units/chartScaleBlock'
import { chartMeanBlock, type ChartEstimateBlock } from '@/services/lego_blocks/units/chartStatsBlock'
import type { ScienceDrawnLineBlock } from '@/services/lego_blocks/units/scienceReadBlock'

// The parts of a chart of lines (ScienceLinesBlock): the lines themselves, the
// names beside them, what the pointer reads, and the stretch that was dragged.

export type ScienceLinesShowBlock = 'band' | 'runs' | 'line'

/** What every part is told: the lines, where they stand and how their amounts are written. */
export interface ScienceLinesPlotBlock {
  lines: readonly ScienceLineBlock[]
  drawn: readonly ScienceDrawnLineBlock[]
  hues: ReadonlyArray<{ color: string; dash?: string }>
  /** Which lines are drawn, by their place. */
  shown: readonly number[]
  places: readonly number[]
  /** The first and last place in view. */
  from: number
  to: number
  x: ChartScaleBlock
  y: ChartScaleBlock
  left: number
  right: number
  top: number
  bottom: number
  isDifference: boolean
  say: (value: number) => string
  sayX: (value: number) => string
}
const half = (amount: ChartEstimateBlock) => (amount.high - amount.low) / 2
const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value))

/** The levels lines are held against, each with its name. */
function Levels({ plot: { lines, hues, y, left, right, top, bottom }, levels, focus }: { plot: ScienceLinesPlotBlock; levels: NonNullable<ScienceLinesBlock['levels']>; focus: number | null }) {
  const heights = chartNamesApartBlock(levels.map(level => y(level.value) - 6), 14, top, bottom)
  return levels.map((level, at) => {
    const own = lines.findIndex(line => line.name === level.line)
    return (
      <g key={level.name + level.line} style={{ opacity: focus === null || focus === own ? 1 : 0.25 }}>
        <path d={`M${left} ${y(level.value)}H${right}`} style={{ stroke: own >= 0 ? hues[own].color : 'var(--science-quiet)', strokeWidth: 1.4, strokeDasharray: '5 5', opacity: 0.75, fill: 'none' }} />
        <text className="science-over" x={right - 2} y={heights[at]} textAnchor="end">{level.name}</text>
      </g>
    )
  })
}

/** Everything that stays when the pointer moves. */
export const ScienceStillLinesBlock = memo(function ScienceStillLinesBlock({ plot, clip, show, isSmooth, focus, near, levels }: { plot: ScienceLinesPlotBlock; clip: string; show: ScienceLinesShowBlock; isSmooth: boolean; focus: number | null; /** The one that is read: a little thicker. */ near: number | null; levels?: ScienceLinesBlock['levels'] }) {
  const { lines, drawn, hues, shown, places, x, y, isDifference } = plot
  // One place past each edge, so that a line leaves the picture and does not end in it.
  const [first, last] = [Math.max(0, plot.from - 1), Math.min(places.length - 1, plot.to + 1)]
  const order = [...shown].sort((a, b) => Number(a === focus) - Number(b === focus))
  return (
    <g clipPath={`url(#${clip})`} pointerEvents="none">
      {isDifference && <path d={`M${x.range[0]} ${y(0)}H${x.range[1]}`} style={{ stroke: 'var(--science-quiet)', strokeWidth: 1.5, strokeDasharray: '6 4' }} />}
      {!isDifference && levels && <Levels plot={plot} levels={levels} focus={focus} />}
      {order.map((at) => {
        const { amounts, points, runs, raw } = drawn[at]
        const { color, dash } = hues[at]
        const joined = places.map((_, one) => one).filter(one => one >= first && one <= last && amounts[one] && !points[one]!.apart)
        const xs = joined.map(one => x(places[one]))
        const crowds = chartCrowdsBlock(xs)
        const mean = (list: number[]) => crowds.map(crowd => (crowd.length === 1 ? list[crowd[0]] : chartMeanBlock(crowd.map(one => list[one]))))
        const cx = mean(xs)
        const curve = (pick: (one: number) => number) => mean(joined.map(one => y(pick(one))))
        const isWide = joined.some(one => amounts[one]!.high > amounts[one]!.low)
        return (
          <g key={lines[at].name} className="science-fades" style={{ opacity: focus === null || focus === at ? 1 : 0.22 }}>
            {show === 'band' && isWide && joined.length > 1 && <path d={chartBandBlock(cx, curve(one => amounts[one]!.high), curve(one => amounts[one]!.low))} style={{ fill: color, opacity: 'var(--science-wash)' }} />}
            {show === 'runs' && runs?.map((run, one) => <path key={one} className="science-line" d={chartCurveBlock(cx, curve(place => run[place]))} style={{ stroke: color, strokeWidth: 1, opacity: 0.4 }} />)}
            {isSmooth && <path className="science-line" d={chartCurveBlock(cx, curve(one => raw[one]!.value))} style={{ stroke: color, strokeWidth: 1, opacity: 0.32 }} />}
            <path className="science-line science-thickens" d={chartCurveBlock(cx, curve(one => amounts[one]!.value))} style={{ stroke: color, strokeWidth: (lines[at].isBaseline ? 1.75 : 2.25) + (at === near ? 0.75 : 0), strokeDasharray: dash }} />
            {joined.length <= 24 && joined.map(one => <ScienceDotMarkBlock key={one} x={x(places[one])} y={y(amounts[one]!.value)} color={color} size={4} />)}
            {points.map((point, one) => (point?.apart && amounts[one] && one >= first && one <= last ? <ScienceDotMarkBlock key={`#${one}`} x={x(places[one])} y={y(amounts[one]!.value)} color={color} isHollow /> : null))}
          </g>
        )
      })}
    </g>
  )
})

interface Named { at: number; end: number | null; height: number; named: number }
/** The last place of each line in view, and where its name stands: beside it, and never on another. */
function useNames({ shown, drawn, y, from, to, top, bottom }: ScienceLinesPlotBlock): Named[] {
  return useMemo(() => {
    const own = shown.map((at) => {
      const { amounts, points } = drawn[at]
      for (let one = to; one >= from; one -= 1) if (amounts[one] && !points[one]!.apart) return { at, end: one, height: clamp(y(amounts[one]!.value), top, bottom - 10) }
      return { at, end: null, height: bottom - 12 }
    })
    const apart = chartNamesApartBlock(own.map(one => one.height), 27, top + 2, bottom - 8)
    return own.map((one, place) => ({ ...one, named: apart[place] }))
  }, [shown, drawn, y, from, to, top, bottom])
}

/** Under the lines the names stand two beside each other, or one, where they and their amounts are too long for half the width. */
export const scienceNameColumnsBlock = (width: number, lines: readonly ScienceLineBlock[]): 1 | 2 => (28 + Math.max(0, ...lines.map(line => line.name.length)) * 7.4 + 52 > width / 2 ? 1 : 2)

/** The names, each with its amount at the end, or its change over the stretch that was dragged. Pressed, a name puts the others back. */
export function ScienceLineNamesBlock({ plot, width, under, isNarrow, stretch, focus, onFocus }: { plot: ScienceLinesPlotBlock; width: number; /** Where the names stand when there is no room beside the lines. */ under: number; isNarrow: boolean; stretch: readonly number[] | null; focus: number | null; onFocus: (line: number | null) => void }) {
  const { lines, drawn, hues, places, x, right, isDifference, say } = plot
  const names = useNames(plot)
  const columns = scienceNameColumnsBlock(width, lines)
  const wide = isNarrow ? width / columns - 4 : width - right - 14
  // A name leaves room for its amount: past the edge neither would be seen
  const [asked, room] = [Math.max(...lines.map(each => each.name.length)) * 7.4, wide - 88]
  const nameWidth = Math.min(asked, room)
  const words = asked > room ? chartNamesShortBlock(lines.map(each => each.name), room, 13) : lines.map(each => each.name)
  return names.map(({ at, end, height, named }, one) => {
    const { color } = hues[at]
    const nx = isNarrow ? (one % columns) * (width / columns) + 4 : right + 12
    const ny = isNarrow ? under + Math.floor(one / columns) * 26 : named
    const last = end === null ? null : drawn[at].amounts[end]
    const [a, b] = stretch ? stretch.map(place => drawn[at].amounts[place]) : [null, null]
    const change = a && b ? b.value - a.value : null
    const said = change ?? last?.value
    const more = change !== null ? (isDifference || !a!.value ? '' : `${scienceNumberBlock((change / Math.abs(a!.value)) * 100, 0)}%`) : last && last.high > last.low ? `±${say(half(last)).replace(/^\+/, '')}` : ''
    const value = said === undefined ? '' : `${change !== null && change > 0 ? '+' : ''}${say(said).replace(/^\+/, change === null && isDifference ? '+' : '')}`
    const hasRoom = !isNarrow || 28 + nameWidth + (value.length + more.length) * 7 < wide
    const press = () => onFocus(focus === at ? null : at)
    const reach = end === null ? right : x(places[end]) + 9
    return (
      <g key={lines[at].name}>
        {last && end !== null && <ScienceDotMarkBlock x={x(places[end])} y={height} color={color} />}
        {!isNarrow && right - reach > 24 && <path className="science-line" d={`M${reach} ${height}H${right - 4}`} style={{ stroke: color, strokeWidth: 1.2, strokeDasharray: '1 5', opacity: 0.6 }} />}
        {!isNarrow && <path className="science-line" d={`M${right - 4} ${height}C${right + 4} ${height} ${right} ${ny} ${right + 7} ${ny}`} style={{ stroke: color, strokeWidth: 1.5, opacity: 0.6 }} />}
        <g
          className="science-press science-fades"
          role="button"
          tabIndex={0}
          aria-pressed={focus === at}
          aria-label={`${lines[at].name}${value && `, ${value}`}`}
          style={{ opacity: focus === null || focus === at ? 1 : 0.5 }}
          onClick={press}
          onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); press() } }}
        >
          <rect className="science-wash" x={nx - 4} y={ny - 13} width={wide} height={26} rx={7} />
          <circle cx={nx + 5} cy={ny} r={4.5} style={{ fill: color }} />
          <text className="science-key" x={nx + 16} y={ny + 4.5}>{words[at] !== lines[at].name && <title>{lines[at].name}</title>}{words[at]}</text>
          {value && <text className="science-value" x={nx + 24 + nameWidth} y={ny + 4.5}>{value}{hasRoom && more && <tspan dx={6} style={{ fill: 'var(--science-quiet)', fontSize: 11, fontWeight: 400 }}>{more}</tspan>}</text>}
        </g>
      </g>
    )
  })
}

/** The needle, the dots it crosses, and both axes answering with the exact figures. */
export function ScienceLinesPointedBlock({ plot, now, hasPlaces }: { plot: ScienceLinesPlotBlock; now: SciencePointerNowBlock; hasPlaces: boolean }) {
  const { drawn, hues, shown, places, x, y, left, top, bottom, say, sayX } = plot
  const { at: place, line } = now
  const over = shown.filter(at => drawn[at].amounts[place])
  return (
    <SciencePointedBlock
      at={x(places[place])}
      dots={over.map(one => ({ key: one, y: y(drawn[one].amounts[place]!.value), color: hues[one].color, words: say(drawn[one].amounts[place]!.value), isHollow: Boolean(drawn[one].points[place]?.apart) }))}
      near={line === null || !over.includes(line) ? null : over.indexOf(line)}
      xAxis={hasPlaces ? null : { scale: x }}
      yAxis={{ scale: y }}
      place={{ left, top: top - 14, bottom }}
      words={sayX(places[place])}
    />
  )
}

/** Every line at that place, the highest first. */
export function ScienceLinesTipBlock({ plot, now, width, isNarrow, axis }: { plot: ScienceLinesPlotBlock; now: SciencePointerNowBlock; width: number; /** The names stand under the picture, not beside it. */ isNarrow: boolean; axis: ScienceLinesBlock['x'] }) {
  const { lines, drawn, hues, shown, places, x, y, left, right, top, bottom, say, sayX } = plot
  const { at: place, line } = now
  const way = useMemo(() => scienceTimeInTheWayBlock(shown.map(one => ({ points: places.map((at, own) => ({ at, value: drawn[one].amounts[own]?.value ?? null })) })), x, y), [shown, places, drawn, x, y])
  const amountOf = (at: number) => drawn[at].amounts[place]!
  const over = shown.filter(at => drawn[at].amounts[place]).sort((a, b) => amountOf(b).value - amountOf(a).value)
  if (over.length === 0) return null
  const amount = line === null ? null : drawn[line].amounts[place]
  const word = axis.unit ?? (axis.places ? '' : axis.name.split(' ').pop()!.toLowerCase())
  return (
    <ScienceTipBlock
      x={x(places[place])}
      y={amount ? y(amount.value) : top + (bottom - top) * 0.4}
      edge={isNarrow ? width : right}
      floor={bottom}
      way={way}
      never={line !== null && amount ? [{ x0: 0, x1: left, y0: y(amount.value) - 10, y1: y(amount.value) + 10 }] : undefined}
      title={`${sayX(places[place])} ${word}`}
      side={over.some(at => half(amountOf(at)) > 0) ? '± 95%' : undefined}
      rows={over.map((at) => {
        const own = amountOf(at)
        const point = drawn[at].points[place]
        return { key: lines[at].name, color: hues[at].color, name: point?.apart ? `${lines[at].name} (${point.apart})` : lines[at].name, value: say(own.value), more: [half(own) > 0 && `±${say(half(own)).replace(/^\+/, '')}`, point?.said].filter(Boolean).join(' · '), on: at === line }
      })}
    />
  )
}

/** The stretch that was dragged, in words, and the way into it. */
export function ScienceStretchBlock({ words, said, onZoom }: { words: string; said: ReactNode; onZoom?: () => void }) {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-1.5 flex justify-center">
      <div className="pointer-events-auto flex items-center gap-3 rounded-full bg-popover py-1 pl-4 pr-1 text-label tabular-nums text-popover-foreground shadow-lg">
        <span className="pr-3"><b className="font-semibold">{words}</b> <span className="text-muted-foreground">{said}</span></span>
        {onZoom && <Button type="button" size="sm" onClick={onZoom}>Zoom in</Button>}
      </div>
    </div>
  )
}
