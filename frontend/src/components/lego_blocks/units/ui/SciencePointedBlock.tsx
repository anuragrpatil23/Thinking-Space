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
