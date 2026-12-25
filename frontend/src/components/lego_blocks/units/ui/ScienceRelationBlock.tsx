import { useId, useMemo, useRef, useState, type PointerEvent } from 'react'
import { useSlidingScalesBlock } from '@/components/lego_blocks/hooks/units/useSlidingScalesBlock'
import { ScienceAxisXBlock, ScienceAxisYBlock, ScienceDotMarkBlock, scienceNumberBlock, SciencePillBlock, ScienceRiseBlock } from '@/components/lego_blocks/units/ui/ScienceAxesBlock'
import { ScienceTipBlock } from '@/components/lego_blocks/units/ui/ScienceFrameBlock'
import type { ScienceDotBlock, ScienceRelationBlock as Props } from '@/components/lego_blocks/units/ui/scienceChartTypesBlock'
import { chartBandBlock, chartCurveBlock, chartLineBlock } from '@/services/lego_blocks/units/chartCurveBlock'
import { chartScaleBlock, type ChartScaleBlock } from '@/services/lego_blocks/units/chartScaleBlock'
import { chartDensityBlock, chartFitBlock, chartMeanBlock, type ChartFitBlock } from '@/services/lego_blocks/units/chartStatsBlock'
import { scienceHueBlock } from '@/services/lego_blocks/units/scienceReadBlock'

export type ScienceFitBlock = 'one' | 'each' | 'none'
export interface ScienceRelationStateBlock { fit: ScienceFitBlock; xLog: boolean }

type Box = readonly [number, number, number, number]
const REACH = 20
const isIn = (dot: ScienceDotBlock, box: Box | null) => !box || (dot.x >= box[0] && dot.x <= box[1] && dot.y >= box[2] && dot.y <= box[3])
export const scienceGroupsBlock = (dots: readonly ScienceDotBlock[]): string[] => [...new Set(dots.map(dot => dot.group ?? ''))]

/** How amounts are written that differ by this much: three figures of the difference. */
const decimalsFor = (values: readonly number[]) => Math.max(0, Math.min(5, 2 - Math.floor(Math.log10(Math.max(...values) - Math.min(...values) || 1))))

/** Where the dots of each group gather, along one side. */
function Hills({ sets, hues, along, base, scale }: { sets: number[][]; hues: string[]; along: 'x' | 'y'; base: number; scale: ChartScaleBlock }) {
  const [from, to] = [Math.min(...scale.range) - 11, Math.max(...scale.range) + 11]
  const places = Array.from({ length: 61 }, (_, at) => from + ((to - from) * at) / 60)
  // Counts, not shares: a group of three is no hill as high as one of forty.
  const hills = sets.map(set => (set.length ? chartDensityBlock(set, places, along === 'x' ? 30 : 20).map(value => value * set.length) : []))
  const most = Math.max(...hills.flat(), 1e-9)
  return (
    <g pointerEvents="none">
      {hills.map((hill, at) => {
        if (!hill.length) return null
        const away = hill.map(value => base + (along === 'x' ? -40 : 36) * (value / most))
        const line = along === 'x' ? chartCurveBlock(places, away) : chartLineBlock(away, places)
        const closed = along === 'x' ? `${line}L${to} ${base}L${from} ${base}Z` : `${line}L${base} ${to}L${base} ${from}Z`
        return <g key={at}><path d={closed} style={{ fill: hues[at], opacity: 0.16 }} /><path className="science-line" d={line} style={{ stroke: hues[at], strokeWidth: 1.5, opacity: 0.85 }} /></g>
      })}
    </g>
  )
}

function Fit({ fit, x, y, color }: { fit: ChartFitBlock; x: ChartScaleBlock; y: ChartScaleBlock; color: string }) {
  const places = Array.from({ length: 41 }, (_, at) => (x.isLog ? fit.from * (fit.to / fit.from) ** (at / 40) : fit.from + ((fit.to - fit.from) * at) / 40))
  const on = places.map(place => fit.at(place))
  const xs = places.map(x)
  // Far from the dots the band is wider than the plot: it ends at its edge, not over the hills
  const clip = useId()
  const [top, bottom] = [Math.min(...y.range) - 12, Math.max(...y.range) + 12]
  return (
    <g pointerEvents="none" clipPath={`url(#${clip})`}>
      <clipPath id={clip}><rect x={Math.min(...x.range) - 12} y={top} width={Math.abs(x.range[1] - x.range[0]) + 24} height={bottom - top} /></clipPath>
      <path d={chartBandBlock(xs, on.map(one => y(one.high)), on.map(one => y(one.low)))} style={{ fill: color, opacity: 0.12 }} />
      <path className="science-line" d={chartLineBlock(xs, on.map(one => y(one.value)))} style={{ stroke: color, strokeWidth: 2 }} />
    </g>
  )
}

/** Two amounts of many things: each a dot, with a fit and how sure it is, and where they gather. */
export function ScienceRelationPictureBlock({ width, isNarrow, props, state, change }: { width: number; isNarrow: boolean; props: Props; state: ScienceRelationStateBlock; change: (patch: Partial<ScienceRelationStateBlock>) => void }) {
  const { dots, x: xAxis, y: yAxis, onPick } = props
  const { fit, xLog } = state
  const groups = useMemo(() => scienceGroupsBlock(dots), [dots])
  const { hues: given } = props
  const hues = useMemo(() => groups.map((group, at) => given?.[group] ?? scienceHueBlock(at).color), [groups, given])
  const isGrouped = groups.length > 1
  const hasNames = isGrouped && props.legend !== false
  const [focus, setFocus] = useState<string | null>(null)
  const [box, setBox] = useState<Box | null>(null)
  const [on, setOn] = useState<ScienceDotBlock | null>(null)
  const down = useRef<{ x: number; y: number; moved: boolean } | null>(null)

  const [left, right, beside, top] = [48, isNarrow ? 2 : 186, isNarrow ? 0 : 40, 94]
  const bottom = top + (isNarrow ? 252 : 344)
  const height = bottom + 58 + (isNarrow && isGrouped ? 40 : 0)
  const edge = width - right - beside
  const place = { left, right: edge, top: top - 14, bottom }
  const ends = useMemo(() => {
    const [xs, ys] = [dots.map(dot => dot.x), dots.map(dot => dot.y)]
    const wide = (values: number[], isLog: boolean, range?: readonly [number, number]): [number, number] => {
      if (range) return [range[0], range[1]]
      const [low, high] = [Math.min(...values), Math.max(...values)]
      if (isLog) return [low / (high / low) ** 0.03, high * (high / low) ** 0.03]
      const air = (high - low || 1) * 0.05
      return [low - air, high + air]
    }
    return { x: wide(xs, xLog, xAxis.range), y: wide(ys, false, yAxis.range) }
  }, [dots, xLog, xAxis.range, yAxis.range])
  const scales = useMemo(() => ({ x: chartScaleBlock(ends.x, [left + 12, edge - 12], xLog), y: chartScaleBlock(ends.y, [bottom - 12, top]) }), [ends, left, edge, bottom, top, xLog])
  const { x, y } = useSlidingScalesBlock(scales, `${xLog}`)
  const seen = useMemo(() => dots.filter(dot => isIn(dot, box) && (focus === null || (dot.group ?? '') === focus)), [dots, box, focus])
  const fits = useMemo(() => {
    if (fit === 'none') return []
    const sets = fit === 'one' || !isGrouped ? [{ name: 'Fit', color: 'var(--science-ink)', dots: seen }] : groups.filter(group => focus === null || focus === group).map(group => ({ name: group, color: hues[groups.indexOf(group)], dots: seen.filter(dot => (dot.group ?? '') === group) }))
    return sets.flatMap((set) => { const line = chartFitBlock(set.dots, xLog); return line ? [{ ...set, line }] : [] })
  }, [fit, seen, groups, hues, focus, isGrouped, xLog])
  const decimals = useMemo(() => ({ x: decimalsFor(dots.map(dot => dot.x)), y: decimalsFor(dots.map(dot => dot.y)) }), [dots])
  const sayY = (value: number) => yAxis.format?.(value) ?? scienceNumberBlock(value, decimals.y)
  const sayX = (value: number) => xAxis.format?.(value) ?? value.toLocaleString('en-US', { maximumSignificantDigits: 3 })
  const signed = (value: number) => `${value > 0 ? '+' : ''}${scienceNumberBlock(value, decimals.y)}`
  const canLog = !xAxis.range && ends.x[0] > 0 && Math.max(...dots.map(dot => dot.x)) / Math.min(...dots.map(dot => dot.x)) >= 5

  const still = useMemo(() => (
    <g pointerEvents="none">
      {dots.map((dot) => {
        const isSeen = isIn(dot, box) && (focus === null || (dot.group ?? '') === focus)
        return <circle key={dot.key} cx={x(dot.x)} cy={y(dot.y)} r={4} style={{ fill: hues[groups.indexOf(dot.group ?? '')], fillOpacity: isSeen ? 0.85 : 0.13, stroke: 'var(--science-ground)', strokeWidth: isSeen ? 1.25 : 0 }} />
      })}
      {fits.map(one => <Fit key={one.name} fit={one.line} x={x} y={y} color={one.color} />)}
    </g>
  ), [dots, box, focus, x, y, fits, groups, hues]) // eslint-disable-line react-hooks/exhaustive-deps -- what is left out follows these
  const way = useMemo(() => seen.map(dot => ({ x0: x(dot.x) - 4, x1: x(dot.x) + 4, y0: y(dot.y) - 4, y1: y(dot.y) + 4 })), [seen, x, y])
  const sets = groups.map(group => seen.filter(dot => (dot.group ?? '') === group))

  const readAt = (event: PointerEvent<SVGSVGElement>) => { const own = event.currentTarget.getBoundingClientRect(); return [event.clientX - own.left, event.clientY - own.top] }
  const onMove = (event: PointerEvent<SVGSVGElement>) => {
    const [px, py] = readAt(event)
    if (down.current && event.pointerType !== 'touch' && (down.current.moved || Math.hypot(px - down.current.x, py - down.current.y) > 4)) {
      down.current.moved = true
      const held = (at: number, [a, b]: readonly [number, number]) => Math.max(Math.min(a, b), Math.min(Math.max(a, b), at))
      const [xs, ys] = [[px, down.current.x].map(at => x.back(held(at, x.range))), [py, down.current.y].map(at => y.back(held(at, y.range)))]
      setOn(null)
      setBox([Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)])
      return
    }
    let best: ScienceDotBlock | null = null
    let away = REACH
    for (const dot of seen) { const gap = Math.hypot(x(dot.x) - px, y(dot.y) - py); if (gap < away) { away = gap; best = dot } }
    if (best !== on) setOn(best)
  }
  const hue = on ? hues[groups.indexOf(on.group ?? '')] : ''
  const from = on && (fits.find(one => one.name === on.group) ?? (fit === 'one' ? fits[0] : undefined))
  return (
    <>
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        role="group"
        tabIndex={0}
        aria-label={`${props.title ?? yAxis.name}. ${yAxis.name} by ${xAxis.name}, ${dots.length} dots.${fits[0] ? ` r ${scienceNumberBlock(fits[0].line.r, 2)}.` : ''}`}
        style={{ touchAction: 'pan-y' }}
        onPointerMove={onMove}
        onPointerLeave={() => setOn(null)}
        onPointerDown={(event) => { const [px, py] = readAt(event); if (event.button || px < left || px > edge || py < top - 16 || py > bottom) return; down.current = { x: px, y: py, moved: false }; if (event.pointerType !== 'touch') event.currentTarget.setPointerCapture?.(event.pointerId) }}
        onPointerUp={() => { const was = down.current; down.current = null; if (!was || was.moved) return; if (box) setBox(null); else if (on) onPick?.(on) }}
        onKeyDown={(event) => { if (event.key === 'Escape' && (box || focus !== null)) { event.stopPropagation(); setBox(null); setFocus(null) } }}
      >
        <ScienceAxisXBlock scale={x} axis={xAxis} place={place} isLog={xLog} read={on ? [x(on.x)] : undefined} onSwitch={canLog ? () => { setOn(null); change({ xLog: !xLog }) } : undefined} />
        <ScienceAxisYBlock scale={y} axis={yAxis} place={place} nameAt={14} isLog={false} read={on ? [y(on.y)] : undefined} />
        <Hills sets={sets.map(set => set.map(dot => x(dot.x)))} hues={hues} along="x" base={top - 20} scale={x} />
        {beside > 0 && <Hills sets={sets.map(set => set.map(dot => y(dot.y)))} hues={hues} along="y" base={edge + 6} scale={y} />}
        {still}
        {box && <rect x={x(box[0])} y={y(box[3])} width={x(box[1]) - x(box[0])} height={y(box[2]) - y(box[3])} rx={3} style={{ fill: 'hsl(var(--info))', fillOpacity: 0.08, stroke: 'hsl(var(--info))', pointerEvents: 'none' }} />}
        {hasNames && groups.map((group, at) => {
          const [nx, ny] = isNarrow ? [at * (width / groups.length) + 2, bottom + 78] : [width - right + 22, top + 10 + at * 28]
          const own = dots.filter(dot => (dot.group ?? '') === group && isIn(dot, box))
          return (
            <g key={group} className="science-press science-fades" role="button" tabIndex={0} aria-pressed={focus === group} aria-label={group} style={{ opacity: focus === null || focus === group ? 1 : 0.5 }} onClick={() => setFocus(was => (was === group ? null : group))} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setFocus(was => (was === group ? null : group)) } }}>
              <rect className="science-wash" x={nx - 4} y={ny - 13} width={isNarrow ? width / groups.length - 4 : right - 20} height={26} rx={7} />
              <circle cx={nx + 6} cy={ny} r={4.5} style={{ fill: hues[at] }} />
              <text className="science-key" x={nx + 18} y={ny + 4} style={{ fontSize: 12.5 }}>{group}</text>
              {!isNarrow && <text x={width - 6} y={ny + 4} textAnchor="end">{own.length ? `${own.length} · ${sayY(chartMeanBlock(own.map(dot => dot.y)))}` : '0'}</text>}
            </g>
          )
        })}
        {!isNarrow && fits.map((one, at) => {
          const ny = top + (hasNames ? groups.length * 28 + 28 : 10) + at * 58
          return (
            <g key={one.name}>
              <text className="science-key" x={width - right + 22} y={ny} style={{ fontSize: 12.5 }}>{one.name}</text>
              <text x={width - right + 22} y={ny + 18}>{xLog ? `${signed(one.line.slope)} ±${scienceNumberBlock(one.line.slopeHalf, decimals.y)} for each ×10` : `slope ${one.line.slope.toLocaleString('en-US', { maximumSignificantDigits: 3 })}`}</text>
              <text x={width - right + 22} y={ny + 34}>r {scienceNumberBlock(one.line.r, 2)} · {one.line.count} dots</text>
            </g>
          )
        })}
        {on && x.target === undefined && (
          <g pointerEvents="none">
            <path d={`M${left + 2} ${y(on.y)}H${x(on.x)}V${bottom}`} style={{ fill: 'none', stroke: hue, strokeWidth: 1.2, opacity: 0.55 }} />
            <ScienceRiseBlock scale={x} axis="x" at={x(on.x)} edge={bottom} color={hue} />
            <ScienceRiseBlock scale={y} axis="y" at={y(on.y)} edge={left} color={hue} />
            <ScienceDotMarkBlock x={x(on.x)} y={y(on.y)} color={hue} size={6} />
            <SciencePillBlock x={left - 13} y={y(on.y)} words={sayY(on.y)} anchor="end" color={hue} />
            <SciencePillBlock x={x(on.x)} y={bottom + 27} words={sayX(on.x)} />
          </g>
        )}
      </svg>
      {on && x.target === undefined && (
        <ScienceTipBlock x={x(on.x)} y={y(on.y)} edge={isNarrow ? width : edge} floor={bottom} way={way} never={[{ x0: 0, x1: left, y0: y(on.y) - 10, y1: y(on.y) + 10 }]} title={<span className="font-semibold text-popover-foreground">{on.name}</span>} rows={from ? [{ key: 'fit', name: 'From the line', value: signed(on.y - from.line.at(on.x).value) }] : []} />
      )}
    </>
  )
}
