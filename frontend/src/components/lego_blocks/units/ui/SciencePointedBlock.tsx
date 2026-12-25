import { ScienceDotMarkBlock, ScienceNeedleBlock, SciencePillBlock, ScienceRiseBlock, type SciencePlaceBlock } from '@/components/lego_blocks/units/ui/ScienceAxesBlock'
import type { ChartRulerMarkBlock, ChartScaleBlock } from '@/services/lego_blocks/units/chartScaleBlock'

export interface SciencePointedDotBlock { key: string | number; y: number; color: string; /** The exact amount, on the side axis. */ words: string; isHollow?: boolean }

/**
 * What the pointer reads, over a picture that is not drawn again: the needle,
 * the dots it crosses with a ring round each, and both axes answering, their
 * marks rising and the exact figures as pills. `near` is the dot that is read
 * at the side.
 */
export function SciencePointedBlock({ at, dots, near, xAxis, yAxis, place: { left, top, bottom }, words, width }: {
  at: number
  dots: readonly SciencePointedDotBlock[]
  near: number | null
  /** What rises along the bottom: the scale's own marks, or these. Null where it has none between its names. */
  xAxis: { scale: ChartScaleBlock; marks?: readonly ChartRulerMarkBlock[] } | null
  yAxis: { scale: ChartScaleBlock; count?: number }
  place: Pick<SciencePlaceBlock, 'left' | 'top' | 'bottom'>
  /** The exact place, on the axis below. */
  words: string
  /** The pill below stays inside this. */
  width?: number
}) {
  const read = near === null ? null : dots[near] ?? null
  return (
    <g pointerEvents="none">
      <ScienceNeedleBlock x={at} top={top} bottom={bottom} />
      {xAxis && <ScienceRiseBlock {...xAxis} axis="x" at={at} edge={bottom} />}
      {read && (
        <>
          <path d={`M${left + 2} ${read.y.toFixed(1)}H${at}`} style={{ stroke: read.color, strokeWidth: 1.2, opacity: 0.55 }} />
          <ScienceRiseBlock {...yAxis} axis="y" at={read.y} edge={left} color={read.color} />
        </>
      )}
      {[...dots].sort((a, b) => Number(a === read) - Number(b === read)).map(dot => <ScienceDotMarkBlock key={dot.key} x={at} y={dot.y} color={dot.color} size={dot === read ? 5.5 : 4} isHollow={dot.isHollow} />)}
      {read && <SciencePillBlock x={left - 13} y={read.y} words={read.words} anchor="end" color={read.color} />}
      <SciencePillBlock x={at} y={bottom + 27} words={words} width={width} />
    </g>
  )
}

/** The amount of the bar that is pointed at, on the axis it stands on: a thin line to it, its marks rising, the exact figure as a pill. */
export function ScienceBarReadBlock({ isLying = false, at, from, edge, scale, count, words, color, width }: {
  isLying?: boolean
  /** Where the bar ends, along the axis. */
  at: number
  /** Where the line begins, at the bar. */
  from: number
  /** Where the axis stands. */
  edge: number
  scale: ChartScaleBlock
  count?: number
  words: string
  /** The bar's; a pile of several has none. */
  color?: string
  width: number
}) {
  // A bar's colour is a light one: what is drawn in it is darkened towards the ink, and its pill has dark words
  const ink = color ? `color-mix(in oklab, ${color} 55%, var(--science-ink))` : 'var(--science-ink)'
  return (
    <g pointerEvents="none">
      <path d={isLying ? `M${at.toFixed(1)} ${from}V${edge}` : `M${edge + 2} ${at.toFixed(1)}H${from}`} style={{ stroke: ink, strokeWidth: 1.2, opacity: 0.55 }} />
      <ScienceRiseBlock scale={scale} axis={isLying ? 'x' : 'y'} at={at} edge={edge} count={count} color={ink} />
      {isLying ? <SciencePillBlock x={at} y={edge + 27} words={words} color={color} isSurface width={width} /> : <SciencePillBlock x={edge - 13} y={at} words={words} anchor="end" color={color} isSurface width={width} />}
    </g>
  )
}
