import { useId, useMemo, useRef, useState, type PointerEvent } from 'react'
import { useSlidingScalesBlock } from '@/components/lego_blocks/hooks/units/useSlidingScalesBlock'
import { ScienceAxisXBlock, ScienceDotMarkBlock, ScienceNeedleBlock, scienceNumberBlock, SciencePillBlock, sciencePillWidthBlock, ScienceRiseBlock } from '@/components/lego_blocks/units/ui/ScienceAxesBlock'
import type { ScienceSpreadBlock as Props } from '@/components/lego_blocks/units/ui/scienceChartTypesBlock'
import { chartCurveBlock } from '@/services/lego_blocks/units/chartCurveBlock'
import { chartNamesShortBlock, chartWordsWidthBlock } from '@/services/lego_blocks/units/chartNamesBlock'
import { chartScaleBlock } from '@/services/lego_blocks/units/chartScaleBlock'
import { chartDensityBlock, chartQuantileBlock } from '@/services/lego_blocks/units/chartStatsBlock'

export interface ScienceSpreadStateBlock { hasDots: boolean; isLog: boolean }
const HUE = 'var(--science-1)'
/** A name's letters, which are heavier than those the widths were measured on. */
const NAME = 13
/** More dots than this are a smear, and slow: every so many is drawn. */
const MOST = 400

/** How the values of each group are spread: the shape, every value, the middle half, and what share lies below the pointer. */
export function ScienceSpreadPictureBlock({ width, isNarrow, props, state, change }: { width: number; isNarrow: boolean; props: Props; state: ScienceSpreadStateBlock; change: (patch: Partial<ScienceSpreadStateBlock>) => void }) {
  const { groups, measure } = props
  const { hasDots } = state
  const clip = useId()
  const [at, setAt] = useState<number | null>(null)
  /** A stretch that was dragged over; it stays until a press. */
  const [part, setPart] = useState<readonly [number, number] | null>(null)
  const down = useRef<{ x: number; moved: boolean } | null>(null)
  const sorted = useMemo(() => groups.map(group => ({ name: group.name, values: [...group.values].filter(value => Number.isFinite(value)).sort((a, b) => a - b) })).filter(group => group.values.length > 0), [groups])
  const isLog = state.isLog && sorted.every(group => group.values[0] > 0)
  const row = isNarrow ? 70 : 78
  const top = 16
  const names = chartNamesShortBlock(sorted.map(group => group.name), isNarrow ? 84 : 180, NAME)
  const left = 20 + Math.max(...names.map(name => chartWordsWidthBlock(name, NAME)))
  const right = isNarrow ? 84 : 180
  const bottom = top + sorted.length * row + 4
  const [low, high] = [Math.min(...sorted.map(group => group.values[0])), Math.max(...sorted.map(group => group.values[group.values.length - 1]))]
  // One value only: some room at both its sides, or there is no axis to read it on
  const lone = high === low && !measure.range ? Math.abs(high) * 0.1 || 1 : 0
  const ends: [number, number] = lone ? [low - lone, high + lone] : measure.range ? [measure.range[0], measure.range[1]] : isLog ? [low / 1.15, high * 1.15] : [low >= 0 && low < high * 0.25 ? 0 : low - (high - low) * 0.05, high + (high - low) * 0.04]
  const { x } = useSlidingScalesBlock({ x: chartScaleBlock(ends, [left + 12, width - right - 12], isLog) }, `${isLog}`)
  const count = isNarrow ? 3 : Math.max(3, Math.min(8, Math.round((width - left - right) / 90)))
  const decimals = Math.max(0, Math.min(12, 2 - Math.floor(Math.log10(high - low || 1))))
  const plain = (value: number) => measure.format?.(value) ?? scienceNumberBlock(value, decimals)
  const unit = measure.unit && measure.unit.length <= 4 ? ` ${measure.unit}` : ''
  const into = isLog ? Math.log10 : (value: number) => value
  const shapes = useMemo(() => sorted.map(({ values }) => {
    const [from, to] = [into(ends[0]), into(ends[1])]
    const places = Array.from({ length: 91 }, (_, one) => from + ((to - from) * one) / 90)
    const hill = chartDensityBlock(values.map(into), places)
    const most = Math.max(...hill)
    const kept = places.map((place, one) => ({ place: isLog ? 10 ** place : place, share: hill[one] / most })).filter(one => one.share > 0.004)
    return { kept, every: Math.max(1, Math.ceil(values.length / MOST)), quarter: chartQuantileBlock(values, 0.25), middle: chartQuantileBlock(values, 0.5), three: chartQuantileBlock(values, 0.75) }
  }), [sorted, isLog, ends[0], ends[1]]) // eslint-disable-line react-hooks/exhaustive-deps -- `into` follows the scale
  const paths = shapes.map(({ kept }, one) => {
    const y = top + one * row + row * 0.58
    const xs = kept.map(({ place }) => x(place))
    const line = chartCurveBlock(xs, kept.map(({ share }) => y - share * row * 0.5))
    return { y, line, area: `${line}L${xs[xs.length - 1].toFixed(1)} ${y}L${xs[0].toFixed(1)} ${y}Z` }
  })
  const value = at === null || part ? null : x.back(at)
  /** From where to where the shapes are filled: up to the pointer, or over the stretch. */
  const filled = part ? [x(part[0]), x(part[1])] as const : at === null ? null : [0, at] as const
  const shareOf = (values: readonly number[]) => values.filter(each => (part ? each >= part[0] && each <= part[1] : value !== null && each <= value)).length / values.length
  const read = part ? [x(part[0]), x(part[1])] : at === null ? [] : [at]
  // Two figures too close to stand beside each other are said as one
  const [first, second] = part ? [plain(part[0]), plain(part[1])] : ['', '']
  const isClose = part !== null && read[1] - read[0] < (sciencePillWidthBlock(first) + sciencePillWidthBlock(second)) / 2 + 6
  const pills = part ? (isClose ? [{ x: (read[0] + read[1]) / 2, words: `${first} to ${second}` }] : [{ x: read[0], words: first }, { x: read[1], words: second }]) : value === null ? [] : [{ x: at!, words: plain(value) }]
  const placeOf = (event: PointerEvent<SVGSVGElement>) => { const own = event.currentTarget.getBoundingClientRect(); return [event.clientX - own.left, event.clientY - own.top] }
  const held = (px: number) => Math.max(x.range[0], Math.min(x.range[1], px))
  return (
    <svg
      width={width}
      height={bottom + 58}
      viewBox={`0 0 ${width} ${bottom + 58}`}
      role="group"
      aria-label={`${props.title ?? measure.name}. ${sorted.map((group, one) => `${group.name}: middle ${plain(shapes[one].middle)}${unit}`).join('; ')}.`}
      style={{ touchAction: 'pan-y' }}
      onPointerLeave={() => setAt(null)}
      onPointerDown={(event) => {
        const [px, py] = placeOf(event)
        if (event.button || event.pointerType === 'touch' || px < x.range[0] - 4 || px > x.range[1] + 4 || py >= bottom) return
        down.current = { x: px, moved: false }
        event.currentTarget.setPointerCapture?.(event.pointerId)
      }}
      onPointerUp={() => { if (down.current && !down.current.moved) setPart(null); down.current = null }}
      onPointerCancel={() => { down.current = null }}
      onPointerMove={(event) => {
        const [px, py] = placeOf(event)
        if (down.current && (down.current.moved || Math.abs(px - down.current.x) > 4)) {
          down.current.moved = true
          const [a, b] = [held(Math.min(px, down.current.x)), held(Math.max(px, down.current.x))]
          if (b > a) setPart([x.back(a), x.back(b)])
          return
        }
        setAt(px >= x.range[0] && px <= x.range[1] && py < bottom && x.target === undefined ? px : null)
      }}
    >
      <defs><clipPath id={clip}><rect x={filled?.[0] ?? 0} y={0} width={filled ? filled[1] - filled[0] : 0} height={bottom} /></clipPath></defs>
      <ScienceAxisXBlock scale={x} axis={measure} place={{ left, right: width - right, top: top - 10, bottom }} count={count} hasLines isLog={isLog} read={pills.length ? pills.map(one => one.x) : undefined} readRoom={pills.length ? Math.max(...pills.map(one => sciencePillWidthBlock(one.words))) / 2 + 4 : undefined} onSwitch={!measure.range && low > 0 && high / low >= 5 ? () => { setAt(null); change({ isLog: !isLog }) } : undefined} />
      {sorted.map((group, one) => {
        const { y, line, area } = paths[one]
        const { quarter, middle, three, every } = shapes[one]
        const isRead = part !== null || value !== null
        const nx = width - right + (isNarrow ? 8 : 22)
        return (
          <g key={group.name} pointerEvents="none">
            <path d={area} style={{ fill: HUE, opacity: 0.15 }} />
            {filled && <path d={area} clipPath={`url(#${clip})`} style={{ fill: HUE, opacity: 0.3 }} />}
            <path className="science-line" d={line} style={{ stroke: HUE, strokeWidth: 2 }} />
            {hasDots && group.values.map((each, place) => (place % every ? null : <circle key={place} cx={x(each)} cy={y + 15 + (((place * 37) % 11) - 5) * 0.9} r={2} style={{ fill: HUE, opacity: 0.42 }} />))}
            <path className="science-line" d={`M${x(quarter)} ${y + 3}H${x(three)}`} style={{ stroke: 'var(--science-ink)', strokeWidth: 3 }} />
            <ScienceDotMarkBlock x={x(middle)} y={y + 3} color="var(--science-ink)" />
            <text className="science-key" x={left - 14} y={y + 4} textAnchor="end" style={{ fontSize: 12.5 }}>{names[one] !== group.name && <title>{group.name}</title>}{names[one]}</text>
            <text className="science-key" x={nx} y={y} style={{ fontSize: 15 }}>{isRead ? `${Math.round(shareOf(group.values) * 100)}%` : `${plain(middle)}${unit}`}</text>
            <text x={nx} y={y + 16}>{part ? `${first} to ${second}` : value === null ? (isNarrow ? `${plain(quarter)}–${plain(three)}` : `middle half ${plain(quarter)} to ${plain(three)}`) : `below ${plain(value)}`}</text>
          </g>
        )
      })}
      {pills.length > 0 && (
        <g pointerEvents="none">
          {read.map((one, place) => <g key={place}><ScienceNeedleBlock x={one} top={top - 10} bottom={bottom} /><ScienceRiseBlock scale={x} axis="x" count={count} at={one} edge={bottom} /></g>)}
          {pills.map((one, place) => <SciencePillBlock key={place} x={one.x} y={bottom + 27} words={one.words} />)}
        </g>
      )}
    </svg>
  )
}
