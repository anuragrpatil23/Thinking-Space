import { memo, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { useDarkModeClassBlock } from '@/components/lego_blocks/hooks/shared/useDarkModeClassBlock'
import { useScienceLookBlock } from '@/components/lego_blocks/hooks/units/useScienceLookBlock'
import { ScienceAxisXBlock, ScienceAxisYBlock, scienceNumberBlock, sciencePillWidthBlock } from '@/components/lego_blocks/units/ui/ScienceAxesBlock'
import { ScienceHatchBlock } from '@/components/lego_blocks/units/ui/ScienceBarsBlock'
import { ScienceTipBlock } from '@/components/lego_blocks/units/ui/ScienceFrameBlock'
import { SciencePointedBlock } from '@/components/lego_blocks/units/ui/SciencePointedBlock'
import type { ScienceTimeBlock as Props, ScienceTimeLineBlock } from '@/components/lego_blocks/units/ui/scienceChartTypesBlock'
import { chartWordsWidthBlock } from '@/services/lego_blocks/units/chartNamesBlock'
import { chartColorBlock, chartPieceLineBlock, type ChartColorBlock } from '@/services/lego_blocks/units/chartPaletteBlock'
import { chartScaleBlock, type ChartRulerMarkBlock, type ChartScaleBlock } from '@/services/lego_blocks/units/chartScaleBlock'
import {
  SCIENCE_TIME_NARROW_BLOCK, scienceNearestTimeBlock, scienceTimeDayBlock, scienceTimeDotWordsBlock, scienceTimeInsideWordsBlock, scienceTimeEdgePlacesBlock, scienceTimeEdgeWidthBlock, scienceTimeInTheWayBlock, scienceTimePathBlock, scienceTimePieceWordsBlock, scienceTimeRulerBlock, scienceTimesBlock, scienceTimeValueBlock, scienceTimeWordsBlock,
} from '@/services/lego_blocks/units/scienceTimeReadBlock'
import type { ScienceSpotBlock } from '@/services/lego_blocks/units/scienceTipPlaceBlock'

interface Plot { x: ChartScaleBlock; y: ChartScaleBlock; left: number; right: number; top: number; bottom: number; width: number; paint: (color: ChartColorBlock) => string; id: string }

/** The same nothing each time, so that what is worked out once stays. */
const NONE: readonly never[] = []
const DASH = { dashed: '6 4', dotted: '1.5 4' } as const
const usual = (value: number) => scienceNumberBlock(value, Number.isInteger(value) ? 0 : 2)

/** The height the page leaves, where the picture is to fill it. */
function useTall(tall: Props['tall']): { ref: React.RefObject<HTMLDivElement>; height: number } {
  const ref = useRef<HTMLDivElement>(null)
  const [own, setOwn] = useState(300)
  const fills = tall === 'fill'
  useLayoutEffect(() => {
    const element = ref.current
    if (!fills || !element) return
    const measure = () => { if (element.clientHeight > 0) setOwn(element.clientHeight) }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [fills])
  return { ref, height: tall === 'fill' ? Math.max(220, own) : tall ?? 380 }
}

/** From the lowest to the highest that is drawn, with a little air; from zero where the amounts are near it. */
function rangeOf({ y, lines, pieces = [], bands = [], dots = [] }: Props, from: number, to: number): [number, number] {
  if (y.range) return [y.range[0], y.range[1]]
  const all = [...lines.flatMap(line => line.points.flatMap(point => (point.value === null || point.at < from || point.at > to ? [] : [point.value]))), ...pieces.flatMap(piece => [piece.low, piece.high]), ...bands.flatMap(band => [band.low, band.high]), ...dots.flatMap(dot => [dot.value, dot.low ?? dot.value, dot.high ?? dot.value])]
  if (all.length === 0) return [0, 1]
  const [low, high] = [Math.min(...all), Math.max(...all)]
  const air = (high - low || Math.abs(high) || 1) * 0.05
  return [low >= 0 && low < high * 0.5 ? 0 : low - air, high + air]
}

function Mark({ mark, x, y, color }: { mark: ScienceTimeLineBlock['mark']; x: number; y: number; color: string }) {
  if (mark === 'diamond') return <path d={`M${x} ${y - 5}l5 5l-5 5l-5 -5Z`} style={{ fill: color }} />
  if (mark === 'square') return <rect x={x - 3} y={y - 3} width={6} height={6} rx={1.5} style={{ fill: color }} />
  return <circle cx={x} cy={y} r={3} style={{ fill: color }} />
}

/** About how many amounts the height has room for. */
const linesUp = (top: number, bottom: number) => Math.max(3, Math.round((bottom - top) / 66))

/** What lies behind the lines: ranges, and blocks with their words. */
function Behind({ props: { bands = [], pieces = [] }, plot: { x, y, top, bottom, left, right, paint, id } }: { props: Props; plot: Plot }) {
  const within = (at: number) => Math.max(top, Math.min(bottom, at))
  const lines = y.round(linesUp(top, bottom)).map(value => y(value))
  return (
    <>
      {bands.map((band) => {
        const [a, b] = [band.from === undefined ? left : Math.max(left, x(band.from)), band.to === undefined ? right : Math.min(right, x(band.to))]
        const [high, low] = [within(y(band.high)), within(y(band.low))]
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
function useWords({ pieces = NONE, lines, today, dots = NONE, edge = NONE }: Props, { x, y, left, right, top, bottom, width }: Plot) {
  return useMemo(() => {
    const drawn = scienceTimeInTheWayBlock(lines.filter(line => line.look !== 'points'), x, y)
    const way = [...drawn]
    if (today) way.push({ x0: x(today.at) - 18, x1: x(today.at) + 18, y0: top - 30, y1: top - 14 })
    for (const dot of dots) way.push({ x0: x(dot.at) - 6, x1: x(dot.at) + 6, y0: y(dot.high ?? dot.value) - 6, y1: y(dot.low ?? dot.value) + 6 })
    const { titles, labels } = scienceTimePieceWordsBlock(pieces, x, y, way)
    const named = dots.flatMap(dot => (dot.label ? [{ key: dot.key, x: x(dot.at), y: y(dot.value), ...dot.label }] : []))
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
type Words = ReturnType<typeof useWords>

function PieceWords({ words: { titles, labels } }: { words: Words }) {
  return (
    <>
      {titles.map(one => <text key={one.key} className="science-name" x={one.x} y={one.y}>{one.words}{one.more && <tspan dx={5}>{one.more}</tspan>}</text>)}
      {labels.map(one => <text key={one.key} className="science-on" x={one.x} y={one.y}>{one.words}</text>)}
    </>
  )
}

const DotWords = ({ words: { beside } }: { words: Words }) => beside.map(one => <text key={one.key} className="science-name" textAnchor={one.anchor} x={one.x} y={one.y}>{one.words}{one.more && <tspan x={one.x} dy={16}>{one.more}</tspan>}</text>)

/** The words at the right: a badge for the amount now, and quiet ones beside it. */
function Edge({ props: { edge: all = [] }, plot: { x, y, left, right, top, bottom, width, paint }, inside }: { props: Props; plot: Plot; inside: Words['inside'] }) {
  const isNarrow = width < SCIENCE_TIME_NARROW_BLOCK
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

function Lines({ props: { lines, dots = [], today, lit = null }, plot, colors }: { props: Props; plot: Plot; colors: readonly string[] }) {
  const { x, y, top, bottom, paint, id } = plot
  /** Back along the next area, which stands in front: their colours never mix. */
  const under = (next: ScienceTimeLineBlock | undefined) => {
    const points = next?.look === 'area' ? next.points.filter(point => point.value !== null) : []
    return points.length > 1 ? [...points].reverse().map(point => `L${x(point.at)} ${y(point.value!)}`).join('') : null
  }
  return (
    <>
      {lines.map((line, at) => {
        const path = line.look === 'points' ? '' : scienceTimePathBlock(line, x, y)
        const known = line.points.filter(point => point.value !== null)
        // A day with nothing known on either side makes no line: it is a dot.
        const alone = line.look === 'points' || line.mark || line.look === 'area' ? [] : line.points.filter((point, place) => point.value !== null && (line.points[place - 1]?.value ?? null) === null && (line.points[place + 1]?.value ?? null) === null)
        const isArea = line.look === 'area' && known.length > 1
        return (
          <g key={line.key} style={{ opacity: lit !== null && lit !== line.key ? 0.2 : undefined }}>
            {line.against && known.length > 1 && [{ key: 'over', from: top - 12, to: y(line.against.value), color: line.against.over }, { key: 'under', from: y(line.against.value), to: bottom, color: line.against.under }].map(part => (
              <g key={part.key}>
                <clipPath id={`${id}-${part.key}${at}`}><rect x={plot.left} y={part.from} width={plot.right - plot.left} height={Math.max(0, part.to - part.from)} /></clipPath>
                <path clipPath={`url(#${id}-${part.key}${at})`} d={`${path}V${y(line.against!.value)}H${x(known[0].at)}Z`} style={{ fill: paint(part.color), opacity: 0.1 }} />
              </g>
            ))}
            {isArea && <path d={`${path}${under(lines[at + 1]) ?? `V${Math.min(bottom, y(0))}H${x(known[0].at)}`}Z`} style={{ fill: colors[at] }} />}
            {line.hasFill && known.length > 1 && (
              <>
                <defs><linearGradient id={`${id}-f${at}`} x1="0" x2="0" y1="0" y2="1"><stop offset="0" style={{ stopColor: colors[at], stopOpacity: 0.3 }} /><stop offset="1" style={{ stopColor: colors[at], stopOpacity: 0.03 }} /></linearGradient></defs>
                <path d={`${path}V${bottom}H${x(known[0].at)}Z`} style={{ fill: `url(#${id}-f${at})` }} />
              </>
            )}
            {path && !isArea && <path className="science-line" d={path} style={{ stroke: colors[at], strokeWidth: line.width ?? 1.9, strokeDasharray: line.look === 'dashed' || line.look === 'dotted' ? DASH[line.look] : undefined }} />}
            {alone.map(point => <Mark key={point.at} mark="dot" x={x(point.at)} y={y(point.value!)} color={colors[at]} />)}
            {(line.mark || line.look === 'points') && known.map(point => <Mark key={point.at} mark={line.mark} x={x(point.at)} y={y(point.value!)} color={colors[at]} />)}
          </g>
        )
      })}
      {today && <path d={`M${x(today.at)} ${top - 12}V${bottom}`} style={{ stroke: 'var(--science-mark-strong)', strokeWidth: 1.2, strokeDasharray: '2 3' }} />}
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

function Strip({ strip, plot: { x, paint }, y, onItem }: { strip: NonNullable<Props['strip']>; plot: Plot; y: number; onItem: (key: string | null) => void }) {
  let last = -99
  return (
    <g onPointerLeave={() => onItem(null)}>
      <text x={0} y={y + 5}>{strip.label}</text>
      {strip.items.map((item) => {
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
const StillBehind = memo(Behind)
const StillFront = memo(function StillFront({ props, plot, words, colors, stripAt, onItem }: { props: Props; plot: Plot; words: Words; colors: readonly string[]; stripAt: number; onItem: (key: string | null) => void }) {
  return (
    <>
      <Lines props={props} plot={plot} colors={colors} />
      <PieceWords words={words} />
      {props.today && <text textAnchor="middle" x={plot.x(props.today.at)} y={plot.top - 18}>{props.today.label}</text>}
      <DotWords words={words} />
      <Edge props={props} plot={plot} inside={words.inside} />
      {props.strip && <Strip strip={props.strip} plot={plot} y={stripAt} onItem={onItem} />}
    </>
  )
})

/** What the axis below says: the page's own amounts, or the days, with the small marks between them. */
function useBottom(own: Props['x'], x: ChartScaleBlock) {
  return useMemo(() => {
    const [[from, to], [left, right]] = [x.domain, x.range]
    if (own) return { axis: own, ruler: own.places?.map((one): ChartRulerMarkBlock => ({ at: x(one.at), size: 3 })) }
    return { axis: { name: '', places: scienceTimeWordsBlock(from, to, right - left + 4) }, ruler: scienceTimeRulerBlock(from, to, right - left + 4).map((mark): ChartRulerMarkBlock => ({ at: x(mark.at), size: mark.size })) }
  }, [own, x])
}

/** What the amounts at the side need: room for the widest that can be read there. */
function roomAtSide(lines: readonly ScienceTimeLineBlock[], [low, high]: readonly [number, number], say: (value: number) => string): number {
  const values = lines.flatMap(({ points }) => { const every = Math.max(1, Math.floor(points.length / 40)); return points.filter((point, at) => point.value !== null && at % every === 0).map(point => point.value!) })
  return Math.max(48, ...[low, high, ...values].map(value => sciencePillWidthBlock(say(value)) + 14))
}

/** Lines over days, each day as it was, with what stands behind them and beside them. */
export function ScienceTimePictureBlock({ width, props }: { width: number; props: Props }) {
  const { lines, y: yAxis, edge = NONE, strip, tip } = props
  const { hostRef, isDark: isNight } = useDarkModeClassBlock<HTMLDivElement>()
  const isDark = useScienceLookBlock() === 'night' || isNight
  const { ref, height } = useTall(props.tall)
  const id = useId().replace(/:/g, '')
  const [on, setOn] = useState<{ at: number; y: number } | null>(null)
  const [item, setItem] = useState<string | null>(null)
  const times = useMemo(() => scienceTimesBlock(lines), [lines])
  const [from, to] = useMemo(() => {
    const ends = [...(times.length ? [times[0], times[times.length - 1]] : []), ...(props.pieces ?? []).flatMap(piece => [piece.from, piece.to])]
    return [props.from ?? Math.min(...ends), props.to ?? Math.max(...ends)]
  }, [times, props.pieces, props.from, props.to])
  const [low, high] = useMemo(() => rangeOf(props, from, to), [props, from, to])
  const say = props.say ?? yAxis.format ?? usual
  const side = useMemo(() => roomAtSide(lines, [low, high], say), [lines, low, high, say])
  const hasAmounts = props.x !== undefined
  const hasTop = Boolean(props.pieces?.some(piece => piece.title))
  const plot = useMemo((): Plot => {
    const [left, right, top] = [side, width - Math.max(8, scienceTimeEdgeWidthBlock(width < SCIENCE_TIME_NARROW_BLOCK ? edge.filter(one => one.isBadge).map(one => ({ ...one, note: undefined })) : edge)), (yAxis.isInTitle ? 26 : 44) + (props.today ? 6 : 0) + (hasTop ? 8 : 0)]
    const bottom = height - (hasAmounts ? 64 : 50) - (strip ? 48 : 0)
    return { left, right, top, bottom, width, id, x: chartScaleBlock([from, to], [left + 2, right - 2]), y: chartScaleBlock([low, high], [bottom, top]), paint: color => chartColorBlock(color, isDark) }
  }, [width, height, side, edge, strip, yAxis.isInTitle, from, to, low, high, isDark, id, props.today, hasTop, hasAmounts])
  const colors = useMemo(() => lines.map((line, at) => chartColorBlock(line.color ?? chartPieceLineBlock(at), isDark)), [lines, isDark])
  const { x, y, left, right, top, bottom } = plot
  const shown = useMemo(() => times.filter(at => at >= from && at <= to), [times, from, to])
  const words = useWords(props, plot)
  const below = useBottom(props.x, x)
  const sayAt = props.x ? props.x.format ?? usual : scienceTimeDayBlock

  const read = on ? lines.flatMap((line, at) => { const value = scienceTimeValueBlock(line, on.at); return value === null ? [] : [{ key: line.key, line: at, name: line.name, color: colors[at], value, y: y(value), words: say(value) }] }) : []
  /** The line the axis at the side reads: the nearest one. */
  const near = on && read.length > 0 ? read.reduce((best, one, at) => (Math.abs(one.y - on.y) < Math.abs(read[best].y - on.y) ? at : best), 0) : null

  const point = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    const [px, py] = [event.clientX - box.left, event.clientY - box.top]
    if (shown.length === 0 || px < left - 4 || px > right + 4 || py > bottom + 6) return setOn(null)
    setOn({ at: shown[scienceNearestTimeBlock(shown, x.back(px))], y: py })
  }
  const step = (event: KeyboardEvent) => {
    if (event.key === 'Escape') return setOn(null)
    if (event.key === 'Enter' && on) return props.onPick?.(on.at)
    const by = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
    if (!by || shown.length === 0) return
    event.preventDefault()
    const now = on ? shown.indexOf(on.at) : by > 0 ? -1 : 0
    // With Shift a tenth of the way, so that years of days can be walked.
    const next = Math.max(0, Math.min(shown.length - 1, on || by > 0 ? now + by * (event.shiftKey ? Math.max(1, Math.round(shown.length / 10)) : 1) : shown.length - 1))
    // The keys stay on the line they are on.
    const held = near === null ? null : scienceTimeValueBlock(lines[read[near].line], shown[next])
    setOn({ at: shown[next], y: held === null ? on?.y ?? top + 40 : y(held) })
  }
  const held = strip?.items.find(one => one.key === item)
  /** Several lines that go on: a level has only its two ends, and says itself. */
  const isMany = lines.filter(line => line.points.length > 2).length > 1
  const told = on && tip?.(on.at)
  const place = { left, right, top: top - 12, bottom }
  const box = (words: ReactNode) => <div className="text-popover-foreground">{words}</div>

  return (
    <div ref={hostRef} className={props.tall === 'fill' ? 'absolute inset-0' : 'relative'}>
      <div ref={ref} className="relative h-full">
        <svg
          width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="group" tabIndex={0}
          aria-label={`${props.title ?? yAxis.name}: ${lines.map(line => line.name).join(', ')}. ${shown.length ? `${sayAt(shown[0])} to ${sayAt(shown[shown.length - 1])}. ` : ''}The arrow keys read it, with Shift in larger steps.`}
          style={{ touchAction: 'pan-y' }}
          onClick={() => { if (on) props.onPick?.(on.at) }}
          onPointerMove={point} onPointerDown={point} onPointerLeave={() => setOn(null)} onKeyDown={step} onBlur={() => setOn(null)}
        >
          <StillBehind props={props} plot={plot} />
          <ScienceAxisXBlock scale={x} axis={below.axis} ruler={below.ruler} place={place} isLog={false} read={on ? [x(on.at)] : undefined} readRoom={on ? sciencePillWidthBlock(sayAt(on.at)) / 2 + 4 : undefined} />
          <ScienceAxisYBlock scale={y} axis={yAxis} place={place} nameAt={yAxis.isInTitle ? null : 12} count={linesUp(top, bottom)} isLog={false} read={near === null ? undefined : [read[near].y]} />
          <StillFront props={props} plot={plot} words={words} colors={colors} stripAt={height - 34} onItem={setItem} />
          {on && <SciencePointedBlock at={x(on.at)} dots={read} near={near} xAxis={{ scale: x, marks: below.ruler }} yAxis={{ scale: y, count: linesUp(top, bottom) }} place={place} words={sayAt(on.at)} width={width} />}
        </svg>
        {on && !held && (told || !tip) && (tip || isMany) && (
          <ScienceTipBlock
            x={x(on.at)} y={near === null ? on.y : read[near].y} edge={right} floor={bottom} roof={top - (props.today || props.pieces?.some(piece => piece.title) ? 32 : 16)} spans={width < SCIENCE_TIME_NARROW_BLOCK} way={words.covered}
            never={near === null ? undefined : [{ x0: 0, x1: left - 13, y0: read[near].y - 10, y1: read[near].y + 10 }, ...read.map(one => ({ x0: x(on.at) - 6, x1: x(on.at) + 6, y0: one.y - 6, y1: one.y + 6 }))]}
            title={told ? box(told) : sayAt(on.at)} rows={told ? [] : read.map((one, at) => ({ key: one.key, name: one.name, color: one.color, value: one.words, on: at === near }))}
          />
        )}
        {held && <ScienceTipBlock x={x(held.at)} y={height - 44} edge={width} title={box(held.tip ?? held.name)} rows={[]} />}
      </div>
    </div>
  )
}
