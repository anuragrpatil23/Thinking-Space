import { memo, useMemo } from 'react'
import { ScienceHatchBlock } from '@/components/lego_blocks/units/ui/ScienceBarsBlock'
import type { ScienceTimeBlock as Props, ScienceTimeLineBlock } from '@/components/lego_blocks/units/ui/scienceChartTypesBlock'
import { chartWordsWidthBlock } from '@/services/lego_blocks/units/chartNamesBlock'
import type { ChartColorBlock } from '@/services/lego_blocks/units/chartPaletteBlock'
import type { ChartScaleBlock } from '@/services/lego_blocks/units/chartScaleBlock'
import {
  SCIENCE_TIME_NARROW_BLOCK, scienceTimeDotWordsBlock, scienceTimeInsideWordsBlock, scienceTimeEdgePlacesBlock, scienceTimeInTheWayBlock, scienceTimePathBlock, scienceTimePieceWordsBlock,
} from '@/services/lego_blocks/units/scienceTimeReadBlock'
import type { ScienceSpotBlock } from '@/services/lego_blocks/units/scienceTipPlaceBlock'

// The parts of a chart along days or along an amount: what stands still while
// the pointer moves over it (ScienceTimePictureBlock).

export interface ScienceTimePlotBlock { x: ChartScaleBlock; y: ChartScaleBlock; left: number; right: number; top: number; bottom: number; width: number; paint: (color: ChartColorBlock) => string; id: string }

/** The same nothing each time, so that what is worked out once stays. */
const NONE: readonly never[] = []
const DASH = { dashed: '6 4', dotted: '1.5 4' } as const

/** From the lowest to the highest that is drawn, with a little air; from zero where the amounts are near it, and never below it where no amount is. A log scale has no zero, so it takes its own ends; so does a stretch zoomed into, from what is in it. */
export function scienceTimeRangeBlock({ y, lines, pieces = [], bands = [], dots = [], edge = [] }: Props, from: number, to: number, isLog: boolean, isPart: boolean): [number, number] {
  if (y.range && !isLog && !isPart) return [y.range[0], y.range[1]]
  const all = [...lines.flatMap(line => (line.band ?? []).flatMap(one => (one.at < from || one.at > to ? [] : [one.low, one.high]))), ...lines.flatMap(line => line.points.flatMap(point => (point.value === null || point.at < from || point.at > to ? [] : [point.value]))), ...pieces.filter(piece => piece.to > from && piece.from < to).flatMap(piece => [piece.low, piece.high]), ...(isPart ? [] : bands).flatMap(band => [band.low, band.high]), ...dots.filter(dot => dot.at >= from && dot.at <= to).flatMap(dot => [dot.value, dot.low ?? dot.value, dot.high ?? dot.value]), ...(isLog && !isPart ? edge.map(one => one.value) : [])].filter(value => !isLog || value > 0)
  if (all.length === 0) return [0, 1]
  const [low, high] = [Math.min(...all), Math.max(...all)]
  if (isLog) { const air = (high / low || 2) ** 0.05; return [low / air, high * air] }
  if (low === 0 && high === 0) return [0, 1]
  const air = (high - low || Math.abs(high)) * 0.05
  return [low >= 0 && low < high * 0.5 ? 0 : low - air, high + air]
}

/** Whether a log scale tells something here: every amount above zero, some twice as large as others, and nothing that is measured from zero. */
export function scienceTimeCanLogBlock({ x, y, lines, pieces = [], dots = [] }: Props): boolean {
  if ((x && y.log === undefined) || pieces.length > 0 || lines.some(line => line.look === 'area' || line.against)) return false
  let [low, high] = [Infinity, -Infinity]
  for (const line of lines) for (const { value } of line.points) if (value !== null) { low = Math.min(low, value); high = Math.max(high, value) }
  return low > 0 && high >= low * 2 && dots.every(dot => (dot.low ?? dot.value) > 0)
}

function Mark({ mark, x, y, color }: { mark: ScienceTimeLineBlock['mark']; x: number; y: number; color: string }) {
  if (mark === 'diamond') return <path d={`M${x} ${y - 5}l5 5l-5 5l-5 -5Z`} style={{ fill: color }} />
  if (mark === 'square') return <rect x={x - 3} y={y - 3} width={6} height={6} rx={1.5} style={{ fill: color }} />
  return <circle cx={x} cy={y} r={3} style={{ fill: color }} />
}

const isIn = (at: number, { domain }: ChartScaleBlock) => at >= domain[0] && at <= domain[1]

/** About how many amounts the height has room for. */
export const scienceTimeLinesUpBlock = (top: number, bottom: number) => Math.max(3, Math.round((bottom - top) / 66))

/** What lies behind the lines: ranges, and blocks with their words. */
function Behind({ props: { bands = [], pieces = [] }, plot: { x, y, top, bottom, left, right, paint, id } }: { props: Props; plot: ScienceTimePlotBlock }) {
  const within = (at: number) => Math.max(top, Math.min(bottom, at))
  const lines = y.round(scienceTimeLinesUpBlock(top, bottom)).map(value => y(value))
  return (
    <>
      {bands.map((band) => {
        const [a, b] = [band.from === undefined ? left : Math.max(left, x(band.from)), band.to === undefined ? right : Math.min(right, x(band.to))]
        const [high, low] = [within(y(band.high)), within(y(y.isLog ? Math.max(band.low, y.domain[0]) : band.low))]
        const color = paint(band.color)
        if (b <= a) return null
        // Its words, clear of a line of the scale that would run through them
        const crossed = lines.find(line => line > high + 3 && line < high + 18)
        const wordsAt = crossed !== undefined && crossed + 15 < low ? crossed + 15 : high + 15
        return (
          <g key={band.key}>
            <rect x={a} y={high} width={b - a} height={Math.max(1, low - high)} style={{ fill: color, opacity: band.strength ?? 0.1 }} />
            <path d={`M${a} ${high}H${b}M${a} ${low}H${b}`} style={{ stroke: color, strokeWidth: 1, opacity: 0.6, strokeDasharray: band.isOpen ? '4 4' : undefined }} />
            {band.label && (chartWordsWidthBlock(band.label, 11.5) + 12 < b - a
              ? <text x={b - 8} y={wordsAt} textAnchor="end">{band.label}</text>
              : <text x={(a + b) / 2} y={high - 6} textAnchor="middle">{band.label}</text>)}
          </g>
        )
      })}
      {pieces.map((piece) => {
        if (piece.look === 'none') return null
        const [a, b] = [Math.max(left, x(piece.from)) + 1, Math.min(right, x(piece.to)) - 1]
        const [high, low] = [y(Math.max(piece.low, piece.high)), y(Math.min(piece.low, piece.high))]
        if (b <= a) return null
        const color = paint(piece.color)
        const isExpected = piece.look === 'expected'
        return (
          <g key={piece.key}>
            {/* A wide hatched stretch lies calmer than a bar: words and a line go over it. */}
            {isExpected && <defs><ScienceHatchBlock id={`${id}-${piece.key}`} color={color} strength={0.45} /></defs>}
            <rect x={a} y={high + (isExpected ? 0 : 0.5)} width={b - a} height={Math.max(1, low - high - (isExpected ? 0 : 1))} rx={2} style={{ fill: isExpected ? `url(#${id}-${piece.key})` : color, stroke: isExpected ? color : undefined, strokeWidth: 1 }} />
          </g>
        )
      })}
    </>
  )
}

/** Where every word in the picture stands, clear of the lines, and all that a box with figures had better not cover. */
export function useScienceTimeWordsBlock({ pieces = NONE, lines, today, dots = NONE, edge = NONE }: Props, { x, y, left, right, top, bottom, width }: ScienceTimePlotBlock) {
  return useMemo(() => {
    const drawn = scienceTimeInTheWayBlock(lines.filter(line => line.look !== 'points'), x, y)
    const way = [...drawn]
    if (today) way.push({ x0: x(today.at) - 18, x1: x(today.at) + 18, y0: top - 30, y1: top - 14 })
    for (const dot of dots) way.push({ x0: x(dot.at) - 6, x1: x(dot.at) + 6, y0: y(dot.high ?? dot.value) - 6, y1: y(dot.low ?? dot.value) + 6 })
    const { titles, labels } = scienceTimePieceWordsBlock(pieces, x, y, way)
    const named = dots.filter(dot => dot.at >= x.domain[0] && dot.at <= x.domain[1]).flatMap(dot => (dot.label ? [{ key: dot.key, x: x(dot.at), y: y(dot.value), ...dot.label }] : []))
    const beside = named.length === 0 ? [] : scienceTimeDotWordsBlock(named, { x0: left + 4, x1: right, y0: top - 14, y1: bottom - 2 }, scienceTimeInTheWayBlock(lines, x, y))
    const inside = width < SCIENCE_TIME_NARROW_BLOCK ? scienceTimeInsideWordsBlock(edge, y, left, right, scienceTimeInTheWayBlock(lines, x, y)) : []
    const spot = (one: { x: number; y: number }, words: string, tall = 16, isEnd = false): ScienceSpotBlock => { const wide = chartWordsWidthBlock(words, 12.5); return { x0: isEnd ? one.x - wide : one.x, x1: isEnd ? one.x : one.x + wide, y0: one.y - 11, y1: one.y - 11 + tall, weight: 8 } }
    const covered: ScienceSpotBlock[] = [
      ...drawn,
      ...way.slice(drawn.length).map(one => ({ ...one, weight: 4 })),
      ...titles.map(one => spot(one, `${one.words} ${one.more ?? ''}`)),
      ...labels.map(one => ({ ...spot(one, one.words), weight: 3 })),
      ...beside.map(one => spot(one, one.words.length > (one.more ?? '').length ? one.words : one.more!, one.more ? 30 : 14, one.anchor === 'end')),
      ...inside.map(one => spot(one, `${one.words} ${one.more ?? ''}`)),
      { x0: 0, x1: left, y0: top, y1: bottom, weight: 8 },
    ]
    return { titles, labels, beside, inside, covered }
  }, [pieces, lines, today, dots, edge, x, y, left, right, top, bottom, width])
}
export type ScienceTimeWordsInBlock = ReturnType<typeof useScienceTimeWordsBlock>

function PieceWords({ words: { titles, labels } }: { words: ScienceTimeWordsInBlock }) {
  return (
    <>
      {titles.map(one => <text key={one.key} className="science-name" x={one.x} y={one.y}>{one.words}{one.more && <tspan dx={5}>{one.more}</tspan>}</text>)}
      {labels.map(one => <text key={one.key} className="science-on" x={one.x} y={one.y}>{one.words}</text>)}
    </>
  )
}

const DotWords = ({ words: { beside } }: { words: ScienceTimeWordsInBlock }) => beside.map(one => <text key={one.key} className="science-name" textAnchor={one.anchor} x={one.x} y={one.y}>{one.words}{one.more && <tspan x={one.x} dy={16}>{one.more}</tspan>}</text>)

/** The words at the right: a badge for the amount now, and quiet ones beside it. */
function Edge({ props: { edge: given = NONE }, plot: { x, y, left, right, top, bottom, width, paint }, inside, isPart }: { props: Props; isPart: boolean; plot: ScienceTimePlotBlock; inside: ScienceTimeWordsInBlock['inside'] }) {
  const isNarrow = width < SCIENCE_TIME_NARROW_BLOCK
  // Zoomed in, an amount that is not in the picture has no height in it
  const all = isPart ? given.filter(one => one.value >= y.domain[0] && one.value <= y.domain[1]) : given
  const edge = isNarrow ? all.filter(one => one.isBadge).map(one => ({ ...one, note: undefined })) : all
  const places = scienceTimeEdgePlacesBlock(edge, y, top, bottom)
  return (
    <>
      {inside.map(one => <text key={one.key} className="science-name" x={one.x} y={one.y}>{one.words}{one.more && <tspan dx={5}>{one.more}</tspan>}</text>)}
      {edge.map((one) => {
        const at = places.get(one.key)!
        const wide = chartWordsWidthBlock(one.label, 13) + 16
        const from = one.from === undefined ? null : Math.max(left, x(one.from)) + 6
        const top0 = one.note ? at - 8 : at
        return (
          <g key={one.key}>
            {from !== null && from < right && <path d={`M${from} ${y(one.value)}H${right}`} style={{ stroke: 'var(--science-mark-strong)', strokeWidth: 1.2, strokeDasharray: '2 3' }} />}
            {one.isBadge
              ? <><rect x={right + 6} y={top0 - 12} width={wide} height={24} rx={7} style={{ fill: `color-mix(in srgb, ${paint(one.color ?? 'currentColor')} var(--science-badge), black)` }} /><text className="science-badge" x={right + 6 + wide / 2} y={top0 + 4.5} textAnchor="middle">{one.label}</text></>
              : <text className="science-name" x={right + 10} y={top0 + 4}>{one.label}</text>}
            {one.note && <text x={right + 10} y={top0 + (one.isBadge ? 26 : 18)}>{one.note}</text>}
          </g>
        )
      })}
    </>
  )
}

/** One line: worked out again when it or its scales change, and not when another is pointed at. */
const Line = memo(function Line({ line, next, at, plot, color, isFaded, isNear }: { line: ScienceTimeLineBlock; next?: ScienceTimeLineBlock; at: number; plot: ScienceTimePlotBlock; color: string; isFaded: boolean; isNear: boolean }) {
  const { x, y, top, bottom, paint, id } = plot
  /** All but the line itself, which alone changes under the pointer. */
  const { path, isArea, behind, over } = useMemo(() => {
    const path = line.look === 'points' ? '' : scienceTimePathBlock(line, x, y)
    const known = line.points.filter(point => point.value !== null)
    // A day with nothing known on either side makes no line: it is a dot.
    const alone = line.look === 'points' || line.mark || line.look === 'area' ? [] : line.points.filter((point, place) => point.value !== null && (line.points[place - 1]?.value ?? null) === null && (line.points[place + 1]?.value ?? null) === null)
    const isArea = line.look === 'area' && known.length > 1
    // Back along the next area, which stands in front: their colours never mix.
    const ahead = next?.look === 'area' ? next.points.filter(point => point.value !== null) : []
    const under = ahead.length > 1 ? [...ahead].reverse().map(point => `L${x(point.at)} ${y(point.value!)}`).join('') : null
    return {
      path,
      isArea,
      behind: (
        <>
          {line.against && known.length > 1 && [{ key: 'over', from: top - 12, to: y(line.against.value), color: line.against.over }, { key: 'under', from: y(line.against.value), to: bottom, color: line.against.under }].map(part => (
            <g key={part.key}>
              <clipPath id={`${id}-${part.key}${at}`}><rect x={plot.left} y={part.from} width={plot.right - plot.left} height={Math.max(0, part.to - part.from)} /></clipPath>
              <path clipPath={`url(#${id}-${part.key}${at})`} d={`${path}V${y(line.against!.value)}H${x(known[0].at)}Z`} style={{ fill: paint(part.color), opacity: 0.1 }} />
            </g>
          ))}
          {line.band && line.band.length > 1 && <path d={`M${line.band.map(one => `${x(one.at)} ${y(one.high)}`).join('L')}L${[...line.band].reverse().map(one => `${x(one.at)} ${y(one.low)}`).join('L')}Z`} style={{ fill: color, opacity: 0.16 }} />}
          {isArea && <path d={`${path}${under ?? `V${Math.min(bottom, y(0))}H${x(known[0].at)}`}Z`} style={{ fill: color }} />}
          {line.hasFill && known.length > 1 && (
            <>
              <defs><linearGradient id={`${id}-f${at}`} x1="0" x2="0" y1="0" y2="1"><stop offset="0" style={{ stopColor: color, stopOpacity: 0.3 }} /><stop offset="1" style={{ stopColor: color, stopOpacity: 0.03 }} /></linearGradient></defs>
              <path d={`${path}V${bottom}H${x(known[0].at)}Z`} style={{ fill: `url(#${id}-f${at})` }} />
            </>
          )}
        </>
      ),
      over: (
        <>
          {alone.map(point => <Mark key={point.at} mark="dot" x={x(point.at)} y={y(point.value!)} color={color} />)}
          {(line.mark || line.look === 'points') && known.map(point => <Mark key={point.at} mark={line.mark} x={x(point.at)} y={y(point.value!)} color={color} />)}
        </>
      ),
    }
  }, [line, next, at, plot, color, x, y, top, bottom, paint, id])
  return (
    <g style={{ opacity: isFaded ? 0.2 : line.isBehind ? 0.3 : undefined }}>
      {behind}
      {path && !isArea && <path className="science-line science-thickens" d={path} style={{ stroke: color, strokeWidth: (line.width ?? 1.9) + (isNear ? 0.75 : 0), strokeDasharray: line.look === 'dashed' || line.look === 'dotted' ? DASH[line.look] : undefined }} />}
      {over}
    </g>
  )
})

function Lines({ props: { lines, dots = [], today, lit = null }, plot, colors, near }: { props: Props; plot: ScienceTimePlotBlock; colors: readonly string[]; near: number | null }) {
  const { x, y, top, bottom, paint } = plot
  return (
    <>
      {lines.map((line, at) => <Line key={line.key} line={line} next={lines[at + 1]} at={at} plot={plot} color={colors[at]} isFaded={lit !== null && lit !== line.key} isNear={at === near} />)}
      {today && isIn(today.at, x) && <path d={`M${x(today.at)} ${top - 12}V${bottom}`} style={{ stroke: 'var(--science-mark-strong)', strokeWidth: 1.2, strokeDasharray: '2 3' }} />}
      {dots.map(dot => (
        <g key={dot.key}>
          {typeof dot.low === 'number' && typeof dot.high === 'number' && <path d={`M${x(dot.at)} ${y(dot.high)}V${y(dot.low)}M${x(dot.at) - 4} ${y(dot.high)}h8M${x(dot.at) - 4} ${y(dot.low)}h8`} style={{ stroke: paint(dot.color), strokeWidth: 1.5 }} />}
          {dot.mark === 'diamond'
            ? <Mark mark="diamond" x={x(dot.at)} y={y(dot.value)} color={paint(dot.color)} />
            : <circle cx={x(dot.at)} cy={y(dot.value)} r={4.5} style={dot.isHollow ? { fill: 'var(--science-ground)', stroke: paint(dot.color), strokeWidth: 2 } : { fill: paint(dot.color) }} />}
        </g>
      ))}
    </>
  )
}

function Strip({ strip, plot: { x, paint }, y, onItem }: { strip: NonNullable<Props['strip']>; plot: ScienceTimePlotBlock; y: number; onItem: (key: string | null) => void }) {
  let last = -99
  return (
    <g onPointerLeave={() => onItem(null)}>
      <text x={0} y={y + 5}>{strip.label}</text>
      {strip.items.filter(item => isIn(item.at, x)).map((item) => {
        const at = x(item.at)
        const half = Math.max(10, item.note ? chartWordsWidthBlock(item.note, 11.5) / 2 + (item.trend ? 9 : 3) : 0)
        const hasNote = at - half > last
        if (hasNote) last = at + half
        return (
          <g key={item.key} role="img" aria-label={item.name} onPointerEnter={() => onItem(item.key)}>
            {/* What is pointed at is larger than what is seen */}
            <circle cx={at} cy={y} r={9} style={{ fill: item.mark ? 'var(--science-hair)' : 'transparent' }} />
            {!item.mark && <circle cx={at} cy={y} r={4.5} style={{ fill: item.color ? paint(item.color) : 'var(--science-quiet)' }} />}
            <text textAnchor="middle" x={at} y={y + 4} style={{ fontWeight: 600, fill: 'var(--science-ink)', fontSize: 11 }}>{item.mark}</text>
            {item.note && hasNote && <text textAnchor="middle" x={at} y={y + 23} style={{ fill: 'var(--science-ink)' }}>{item.trend && <tspan style={{ fill: item.color ? paint(item.color) : undefined, fontSize: 8.5 }}>{item.trend === 'up' ? '▲' : '▼'}{' '}</tspan>}{item.note}</text>}
          </g>
        )
      })}
    </g>
  )
}

/** Everything that stays when the pointer moves: a thousand days are drawn once. In two halves, the axes between them, whose words make room for what is read. */
export const ScienceTimeBehindBlock = memo(Behind)
export const ScienceTimeFrontBlock = memo(function ScienceTimeFrontBlock({ props, plot, words, colors, near, isPart, stripAt, onItem }: { props: Props; /** A stretch of the whole is in view. */ isPart: boolean; /** The line that is read: a little thicker. */ near: number | null; plot: ScienceTimePlotBlock; words: ScienceTimeWordsInBlock; colors: readonly string[]; stripAt: number; onItem: (key: string | null) => void }) {
  return (
    <>
      {/* A line leaves the picture and does not end in it; opened, the lines come in from the left, once */}
      <defs><clipPath id={`${plot.id}-in`}><rect className="science-open" x={plot.left - 8} y={0} width={Math.max(0, plot.right - plot.left + 16)} height={plot.bottom + 8} /></clipPath></defs>
      <g clipPath={`url(#${plot.id}-in)`}><Lines props={props} plot={plot} colors={colors} near={near} /></g>
      <g className="science-fades" style={{ opacity: plot.x.target ? 0 : 1 }}>
        <PieceWords words={words} />
        <DotWords words={words} />
      </g>
      {props.today && isIn(props.today.at, plot.x) && <text textAnchor="middle" x={Math.min(plot.width - 14, plot.x(props.today.at))} y={plot.top - 18}>{props.today.label}</text>}
      <Edge props={props} plot={plot} inside={words.inside} isPart={isPart} />
      {props.strip && <Strip strip={props.strip} plot={plot} y={stripAt} onItem={onItem} />}
    </>
  )
})
