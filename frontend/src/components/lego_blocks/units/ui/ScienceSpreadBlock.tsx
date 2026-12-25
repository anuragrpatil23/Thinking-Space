import { useId, useMemo, useState } from 'react'
import { useSlidingScalesBlock } from '@/components/lego_blocks/hooks/units/useSlidingScalesBlock'
import { ScienceAxisXBlock, ScienceDotMarkBlock, ScienceNeedleBlock, scienceNumberBlock, SciencePillBlock, ScienceRiseBlock } from '@/components/lego_blocks/units/ui/ScienceAxesBlock'
import type { ScienceSpreadBlock as Props } from '@/components/lego_blocks/units/ui/scienceChartTypesBlock'
import { chartCurveBlock } from '@/services/lego_blocks/units/chartCurveBlock'
import { chartScaleBlock } from '@/services/lego_blocks/units/chartScaleBlock'
import { chartDensityBlock, chartQuantileBlock } from '@/services/lego_blocks/units/chartStatsBlock'

export interface ScienceSpreadStateBlock { hasDots: boolean; isLog: boolean }
const HUE = 'var(--science-1)'
/** More dots than this are a smear, and slow: every so many is drawn. */
const MOST = 400

/** How the values of each group are spread: the shape, every value, the middle half, and what share lies below the pointer. */
export function ScienceSpreadPictureBlock({ width, isNarrow, props, state, change }: { width: number; isNarrow: boolean; props: Props; state: ScienceSpreadStateBlock; change: (patch: Partial<ScienceSpreadStateBlock>) => void }) {
  const { groups, measure } = props
  const { hasDots } = state
  const clip = useId()
  const [at, setAt] = useState<number | null>(null)
  const sorted = useMemo(() => groups.map(group => ({ name: group.name, values: [...group.values].filter(value => Number.isFinite(value)).sort((a, b) => a - b) })).filter(group => group.values.length > 0), [groups])
  const isLog = state.isLog && sorted.every(group => group.values[0] > 0)
  const row = isNarrow ? 70 : 78
  const top = 16
  const left = Math.min(isNarrow ? 104 : 200, 26 + Math.max(...sorted.map(group => group.name.length)) * 7.2)
  const right = isNarrow ? 84 : 180
  const bottom = top + sorted.length * row + 4
  const [low, high] = [Math.min(...sorted.map(group => group.values[0])), Math.max(...sorted.map(group => group.values[group.values.length - 1]))]
  const ends: [number, number] = measure.range ? [measure.range[0], measure.range[1]] : isLog ? [low / 1.15, high * 1.15] : [low >= 0 && low < high * 0.25 ? 0 : low - (high - low) * 0.05, high + (high - low) * 0.04]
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
  const value = at === null ? null : x.back(at)
  return (
    <svg
      width={width}
      height={bottom + 58}
      viewBox={`0 0 ${width} ${bottom + 58}`}
      role="group"
      aria-label={`${props.title ?? measure.name}. ${sorted.map((group, one) => `${group.name}: middle ${plain(shapes[one].middle)}${unit}`).join('; ')}.`}
      style={{ touchAction: 'pan-y' }}
      onPointerLeave={() => setAt(null)}
      onPointerMove={(event) => {
        const own = event.currentTarget.getBoundingClientRect()
        const [px, py] = [event.clientX - own.left, event.clientY - own.top]
        setAt(px >= x.range[0] && px <= x.range[1] && py < bottom && x.target === undefined ? px : null)
      }}
    >
      <defs><clipPath id={clip}><rect x={0} y={0} width={at ?? 0} height={bottom} /></clipPath></defs>
      <ScienceAxisXBlock scale={x} axis={measure} place={{ left, right: width - right, top: top - 10, bottom }} count={count} hasLines isLog={isLog} read={at === null ? undefined : [at]} onSwitch={!measure.range && low > 0 && high / low >= 5 ? () => { setAt(null); change({ isLog: !isLog }) } : undefined} />
      {sorted.map((group, one) => {
        const { y, line, area } = paths[one]
        const { quarter, middle, three, every } = shapes[one]
        const below = value === null ? 0 : group.values.filter(each => each <= value).length / group.values.length
        const nx = width - right + (isNarrow ? 8 : 22)
        return (
          <g key={group.name} pointerEvents="none">
            <path d={area} style={{ fill: HUE, opacity: 0.15 }} />
            {at !== null && <path d={area} clipPath={`url(#${clip})`} style={{ fill: HUE, opacity: 0.3 }} />}
            <path className="science-line" d={line} style={{ stroke: HUE, strokeWidth: 2 }} />
            {hasDots && group.values.map((each, place) => (place % every ? null : <circle key={place} cx={x(each)} cy={y + 15 + (((place * 37) % 11) - 5) * 0.9} r={2} style={{ fill: HUE, opacity: 0.42 }} />))}
            <path className="science-line" d={`M${x(quarter)} ${y + 3}H${x(three)}`} style={{ stroke: 'var(--science-ink)', strokeWidth: 3 }} />
            <ScienceDotMarkBlock x={x(middle)} y={y + 3} color="var(--science-ink)" />
            <text className="science-key" x={left - 14} y={y + 4} textAnchor="end" style={{ fontSize: 12.5 }}>{group.name}</text>
            <text className="science-key" x={nx} y={y} style={{ fontSize: 15 }}>{value === null ? `${plain(middle)}${unit}` : `${Math.round(below * 100)}%`}</text>
            <text x={nx} y={y + 16}>{value === null ? (isNarrow ? `${plain(quarter)}–${plain(three)}` : `middle half ${plain(quarter)} to ${plain(three)}`) : `below ${plain(value)}`}</text>
          </g>
        )
      })}
      {at !== null && value !== null && (
        <g pointerEvents="none">
          <ScienceNeedleBlock x={at} top={top - 10} bottom={bottom} />
          <ScienceRiseBlock scale={x} axis="x" count={count} at={at} edge={bottom} />
          <SciencePillBlock x={at} y={bottom + 27} words={plain(value)} />
        </g>
      )}
    </svg>
  )
}
