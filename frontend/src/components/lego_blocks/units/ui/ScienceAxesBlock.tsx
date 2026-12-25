import { useState } from 'react'
import { chartDecimalsBlock, chartRoomBlock, chartRulerBlock, type ChartRulerMarkBlock, type ChartScaleBlock } from '@/services/lego_blocks/units/chartScaleBlock'
import { chartWordsWidthBlock } from '@/services/lego_blocks/units/chartNamesBlock'
import { useScienceLookBlock } from '@/components/lego_blocks/hooks/units/useScienceLookBlock'
import type { ScienceAxisBlock } from '@/components/lego_blocks/units/ui/scienceChartTypesBlock'

// The ground of a scientific chart: a ruler of rounded marks and no line, the
// axis names, the faint lines behind, and what the pointer does to them.

const LONG = [0, 5, 7.5, 11] as const
/** Where the ruler starts, away from the plot. */
const OFF = 5
export const SCIENCE_EACH_BLOCK = { x: 150, y: 74 }

export interface SciencePlaceBlock { left: number; right: number; top: number; bottom: number }

const minus = (words: string) => words.replace(/^-/, '−')
/** An amount with this many decimals, a true minus, and no minus zero. */
export function scienceNumberBlock(value: number, decimals: number): string {
  const said = value.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
  return minus(Number(value.toFixed(decimals)) === 0 ? said.replace('-', '') : said)
}
const roundSaid = (axis: ScienceAxisBlock, values: readonly number[], isLog: boolean) => {
  const decimals = chartDecimalsBlock(values)
  return (value: number) => axis.format?.(value) ?? (isLog ? minus(value.toLocaleString('en-US', { maximumSignificantDigits: 3 })) : scienceNumberBlock(value, decimals))
}

const isWhole = (value: number) => Math.abs(value - Math.round(value)) < 1e-6 * Math.max(1, Math.abs(value))
/** No mark between two whole things. */
const wholeOnly = <M extends { at: number }>(marks: M[], scale: ChartScaleBlock, axis: ScienceAxisBlock) => (axis.isWhole ? marks.filter(mark => isWhole(scale.back(mark.at))) : marks)

function Name({ axis, isLog, canSwitch, isHidden, ...at }: { axis: ScienceAxisBlock; isLog: boolean; canSwitch: boolean; isHidden?: boolean; x: number; y: number; textAnchor?: 'end' }) {
  const word = canSwitch || isLog ? (isLog ? 'log' : 'linear') : null
  return (
    <text className="science-name science-fades" style={{ opacity: isHidden ? 0 : 1 }} {...at}>
      {axis.name}
      {axis.unit && <tspan dx={6}>{axis.unit}</tspan>}
      {word && axis.unit && <tspan dx={4}>·</tspan>}
      {word && <tspan dx={axis.unit ? 4 : 6} className="science-word">{word}</tspan>}
    </text>
  )
}

/** What a press on the axis does, on its outer side, so that it covers nothing. */
function Hint({ words, x, y }: { words: string; x: number; y: number }) {
  const width = words.length * 6.4 + 20
  return (
    <g pointerEvents="none" transform={`translate(${x - width / 2} ${y})`}>
      <rect width={width} height={24} rx={8} style={{ fill: 'hsl(var(--popover))', filter: 'drop-shadow(0 1px 1px hsl(0 0% 0% / 0.08)) drop-shadow(0 4px 12px hsl(0 0% 0% / 0.16))' }} />
      <text x={width / 2} y={16} textAnchor="middle" style={{ fill: 'hsl(var(--popover-foreground))', fontSize: 12 }}>{words}</text>
    </g>
  )
}

interface SwitchProps {
  isLog: boolean
  onSwitch?: () => void
  /** Where on it something is read off now: its own amounts there make room. */
  read?: readonly number[]
}
const switchKeys = (onSwitch: () => void) => (event: React.KeyboardEvent) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.stopPropagation(); onSwitch() } }
const switchSaid = (axis: ScienceAxisBlock, isLog: boolean) => `${axis.name}: ${isLog ? 'log' : 'linear'} scale. Change to ${isLog ? 'linear' : 'log'}`

export function ScienceAxisXBlock({ scale, axis, place, count = chartRoomBlock(scale, SCIENCE_EACH_BLOCK.x), hasLines = false, ruler, readRoom = 30, isLog, onSwitch, read = [] }: SwitchProps & {
  scale: ChartScaleBlock
  axis: ScienceAxisBlock
  place: SciencePlaceBlock
  count?: number
  /** Faint lines up from the round amounts, where nothing is read off the side. */
  hasLines?: boolean
  /** Its marks, where its names are set places: the days between the named ones. */
  ruler?: readonly ChartRulerMarkBlock[]
  /** Half of what the figure read off it takes. */
  readRoom?: number
}) {
  const look = useScienceLookBlock()
  const [at, setAt] = useState<number | null>(null)
  const round = axis.places ? axis.places.map(one => one.at) : scale.round(count).filter(value => !axis.isWhole || isWhole(value))
  const marks = ruler ?? (axis.places ? round.map(value => ({ at: scale(value), size: 3 as const })) : wholeOnly(chartRulerBlock(scale, count), scale, axis))
  const say = roundSaid(axis, round, scale.isLog)
  const { bottom, top } = place
  let last = -99
  const words = (axis.places ?? round.map((value): { at: number; label: string; under?: string } => ({ at: value, label: say(value) }))).filter(({ at: value, label }) => {
    const half = label.length * 3.15
    if (scale(value) - half <= last + 8) return false
    last = scale(value) + half
    return true
  })
  const under = axis.places?.some(one => one.under) ? 15 : 0
  const [from, to] = scale.range
  return (
    <g className="science-axis">
      {onSwitch && <rect className="science-bed" x={from - 28} y={bottom - 1} width={to - from + 56} height={40 + under} rx={10} />}
      {look === 'paper' && <path d={marks.filter(mark => mark.at > place.left + 3 && mark.at < place.right - 3).map(mark => `M${mark.at.toFixed(1)} ${top}V${bottom}`).join('')} style={{ stroke: 'var(--science-paper)', strokeWidth: 0.75, fill: 'none' }} />}
      {(hasLines || look === 'paper') && <path className="science-hair" d={round.map(value => `M${scale(value).toFixed(1)} ${top}V${bottom}`).join('')} style={look === 'paper' ? { stroke: 'var(--science-paper-strong)' } : undefined} />}
      {marks.map((mark, at) => <path key={at} className={`science-mark${mark.size === 3 ? ' science-mark-strong' : ''}`} d={`M${mark.at.toFixed(2)} ${bottom + OFF}v${LONG[mark.size]}`} />)}
      {words.map(one => (
        <text key={one.at} className="science-number science-fades" textAnchor="middle" x={scale(one.at)} y={bottom + 31} style={{ opacity: read.some(at => Math.abs(at - scale(one.at)) < one.label.length * 3.2 + readRoom) ? 0 : 1 }}>
          {one.label}
          {one.under && <tspan x={scale(one.at)} dy={15} style={{ fill: 'var(--science-quiet)' }}>{one.under}</tspan>}
        </text>
      ))}
      {axis.places?.map((one, at, all) => (one.afterBreak && at > 0 ? <path key={`#${one.at}`} className="science-mark science-mark-strong" d={`M${(scale(one.at) + scale(all[at - 1].at)) / 2 - 5} ${bottom + 16}l4 -11m2 11l4 -11`} /> : null))}
      <Name axis={axis} isLog={isLog} canSwitch={Boolean(onSwitch)} x={to + 12} y={bottom + 51 + under} textAnchor="end" />
      {onSwitch && (
        <rect
          className="science-hit"
          x={from - 28}
          y={bottom - 2}
          width={to - from + 56}
          height={58 + under}
          rx={10}
          tabIndex={0}
          role="button"
          aria-label={switchSaid(axis, isLog)}
          onClick={() => { setAt(null); onSwitch() }}
          onKeyDown={switchKeys(onSwitch)}
          onPointerMove={(event) => { if (event.pointerType !== 'touch') setAt(event.clientX - (event.currentTarget.ownerSVGElement?.getBoundingClientRect().left ?? 0)) }}
          onPointerLeave={() => setAt(null)}
        />
      )}
      {at !== null && <Hint words={`Click for ${isLog ? 'linear' : 'log'}`} x={Math.min(at, to - (axis.name.length + (axis.unit?.length ?? 0)) * 6.6 - 96)} y={bottom + 45 + under} />}
    </g>
  )
}

export function ScienceAxisYBlock({ scale, axis, place, count = chartRoomBlock(scale, SCIENCE_EACH_BLOCK.y), nameAt, isNameHidden, hasRuler = true, isLog, onSwitch, read = [] }: SwitchProps & {
  scale: ChartScaleBlock
  axis: ScienceAxisBlock
  place: SciencePlaceBlock
  count?: number
  /** How high its name stands; over the plot when left out. */
  nameAt?: number | null
  /** While something else stands where it is. */
  isNameHidden?: boolean
  /** The marks between the round amounts. */
  hasRuler?: boolean
}) {
  const look = useScienceLookBlock()
  const [at, setAt] = useState<{ x: number; y: number } | null>(null)
  const round = scale.round(count)
  const marks = hasRuler ? wholeOnly(chartRulerBlock(scale, count), scale, axis) : []
  const say = roundSaid(axis, round, scale.isLog)
  const { left, right } = place
  const [low, high] = scale.range
  return (
    <g className="science-axis">
      {onSwitch && <rect className="science-bed" x={-6} y={high - 15} width={left + 4} height={low - high + 30} rx={10} />}
      {look === 'paper' && <path d={marks.filter(mark => mark.at > high - 10 && mark.at < low + 10).map(mark => `M${left} ${mark.at.toFixed(1)}H${right}`).join('')} style={{ stroke: 'var(--science-paper)', strokeWidth: 0.75, fill: 'none' }} />}
      <path className="science-hair" d={round.map(value => `M${left} ${scale(value).toFixed(1)}H${right}`).join('')} style={look === 'paper' ? { stroke: 'var(--science-paper-strong)' } : undefined} />
      {marks.map((mark, at) => <path key={at} className={`science-mark${mark.size === 3 ? ' science-mark-strong' : ''}`} d={`M${left - OFF} ${mark.at.toFixed(2)}h${(-LONG[mark.size] * 0.72).toFixed(1)}`} />)}
      {round.map(value => <text key={value} className="science-number science-fades" textAnchor="end" x={left - 20} y={scale(value) + 4} style={{ opacity: read.some(at => Math.abs(at - scale(value)) < 16) ? 0 : 1 }}>{say(value)}</text>)}
      {nameAt !== null && <Name axis={axis} isLog={isLog} canSwitch={Boolean(onSwitch)} x={0} y={nameAt ?? high - 26} isHidden={isNameHidden} />}
      {onSwitch && (
        <rect
          className="science-hit"
          x={-6}
          y={high - 40}
          width={left + 4}
          height={low - high + 56}
          rx={10}
          tabIndex={0}
          role="button"
          aria-label={switchSaid(axis, isLog)}
          onClick={() => { setAt(null); onSwitch() }}
          onKeyDown={switchKeys(onSwitch)}
          onPointerMove={(event) => {
            if (event.pointerType === 'touch') return
            const box = event.currentTarget.ownerSVGElement?.getBoundingClientRect()
            if (!box) return
            const words = `Click for ${isLog ? 'linear' : 'log'}`.length * 6.4 + 20
            // Outside, where the window has room there; else under the axis.
            const isOutside = box.left - 13 - words >= 8
            setAt(isOutside ? { x: -13 - words / 2, y: event.clientY - box.top - 12 } : { x: Math.max(left - 2 - words / 2, 8 - box.left + words / 2), y: low + 20 })
          }}
          onPointerLeave={() => setAt(null)}
        />
      )}
      {at && <Hint words={`Click for ${isLog ? 'linear' : 'log'}`} x={at.x} y={at.y} />}
    </g>
  )
}

/** The marks near the pointer rise towards it. */
export function ScienceRiseBlock({ scale, axis, at, edge, count = chartRoomBlock(scale, SCIENCE_EACH_BLOCK[axis]), marks, color = 'var(--science-ink)' }: { scale: ChartScaleBlock; /** In place of the scale's own. */ marks?: readonly ChartRulerMarkBlock[]; axis: 'x' | 'y'; at: number; edge: number; count?: number; color?: string }) {
  return (
    <>
      {(marks ?? chartRulerBlock(scale, count)).map((mark, place) => {
        const near = Math.exp(-(((mark.at - at) / (axis === 'x' ? 15 : 13)) ** 2))
        if (near < 0.06) return null
        const path = axis === 'x' ? `M${mark.at.toFixed(2)} ${edge + OFF + LONG[mark.size]}V${edge + OFF - 9 * near}` : `M${edge - OFF - LONG[mark.size] * 0.72} ${mark.at.toFixed(2)}H${edge - OFF + 8 * near}`
        return <path key={place} d={path} style={{ stroke: color, strokeWidth: 1.5, strokeLinecap: 'round', opacity: 0.25 + 0.7 * near }} />
      })}
    </>
  )
}

export const sciencePillWidthBlock = (words: string) => Math.ceil(chartWordsWidthBlock(words, 11.8)) + 14

/** An amount read off an axis, whose own amounts there make room for it (`read`). */
export function SciencePillBlock({ x, y, words, anchor = 'middle', color, isSurface = false, width: whole }: { x: number; y: number; words: string; anchor?: 'middle' | 'end'; color?: string; /** The colour is a light one, as of a bar: dark words on it as it is. */ isSurface?: boolean; /** It stays inside a picture this wide. */ width?: number }) {
  const width = sciencePillWidthBlock(words)
  const free = anchor === 'middle' ? x - width / 2 : x - width
  const left = whole === undefined ? free : Math.max(0, Math.min(whole - width, free))
  return (
    <>
      <rect x={left} y={y - 10} width={width} height={20} rx={10} style={{ fill: !color ? 'var(--science-pill)' : isSurface ? color : `color-mix(in srgb, ${color} var(--science-badge), black)` }} />
      <text className="science-pill" x={left + width / 2} y={y + 4} style={{ fill: !color ? 'var(--science-pill-ink)' : isSurface ? '#1f242e' : 'var(--science-badge-ink)' }}>{words}</text>
    </>
  )
}

/** The line under the pointer, fading away from the axis. */
export function ScienceNeedleBlock({ x, top, bottom }: { x: number; top: number; bottom: number }) {
  return (
    <>
      <path d={`M${x} ${top}V${top + (bottom - top) * 0.3}`} style={{ stroke: 'var(--science-ink)', strokeWidth: 1.2, opacity: 0.12 }} />
      <path d={`M${x} ${top + (bottom - top) * 0.3}V${bottom}`} style={{ stroke: 'var(--science-ink)', strokeWidth: 1.2, opacity: 0.42 }} />
    </>
  )
}

export const ScienceDotMarkBlock = ({ x, y, color, size = 4.5, isHollow = false }: { x: number; y: number; color: string; size?: number; isHollow?: boolean }) => (
  <circle cx={x} cy={y} r={size} style={isHollow ? { fill: 'var(--science-ground)', stroke: color, strokeWidth: 2 } : { fill: color, stroke: 'var(--science-ground)', strokeWidth: 2 }} />
)
