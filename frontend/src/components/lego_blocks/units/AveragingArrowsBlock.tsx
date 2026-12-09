// An average, drawn as many small arrows adding into one. Each scored piece's
// own slope on one weight is a small sideways arrow; laid head to tail, one
// row down for each, they wander and end at the total. Dividing the total by
// how many there are gives the average, the one arrow the update uses. Most
// arrows cancel, which is the reason for collecting before changing anything.
import { averagingWalkBlock } from '@/services/lego_blocks/units/trainingPictureMathBlock'

export interface AveragingArrowsBlockProps {
  each: number[]
  /** The recorded average, checked against the drawn one. */
  recorded?: number | null
  width?: number
  height?: number
  colour?: string
}

export default function AveragingArrowsBlock({ each, recorded = null, width = 300, height = 200, colour = '#0284c7' }: AveragingArrowsBlockProps) {
  const walk = averagingWalkBlock(each)
  const reach = Math.max(1e-12, ...walk.sums.map(Math.abs), Math.abs(walk.total))
  const left = 10, right = width - 10, top = 8, bottom = height - 34
  const mid = (left + right) / 2
  const x = (v: number) => mid + (v / reach) * ((right - left) / 2)
  const y = (i: number) => top + (i / Math.max(1, walk.count)) * (bottom - top)
  const path = ['M', x(0).toFixed(1), y(0).toFixed(1), ...walk.sums.flatMap((s, i) => ['L', x(s).toFixed(1), y(walk.at[i]).toFixed(1)])].join(' ')
  const agrees = recorded === null ? null : Math.abs(recorded - walk.average) <= Math.max(1e-9, Math.abs(recorded) * 0.01)
  const end = x(walk.total)
  return (
    <figure className="m-0">
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Each scored piece's slope, added head to tail" className="text-foreground">
        <line x1={mid} y1={top} x2={mid} y2={bottom} stroke="currentColor" strokeOpacity={0.2} />
        <path d={path} fill="none" stroke={colour} strokeOpacity={0.55} strokeWidth={1} />
        <line x1={mid} y1={bottom + 10} x2={end} y2={bottom + 10} stroke={colour} strokeWidth={3} />
        <path d={`M${end},${bottom + 10} l${end >= mid ? -7 : 7},-5 m0,10 l${end >= mid ? 7 : -7},-5`} stroke={colour} strokeWidth={2.5} fill="none" />
        <text x={mid} y={bottom + 27} textAnchor="middle" fontSize={10.5} className="fill-foreground font-sans">
          {walk.count.toLocaleString('en-US')} arrows add to {walk.total.toPrecision(3)}; ÷ {walk.count.toLocaleString('en-US')} = {walk.average.toPrecision(3)}
        </text>
      </svg>
      {agrees !== null && (
        <figcaption className="font-sans text-[11px] text-muted-foreground">
          Recorded average {recorded!.toPrecision(3)}: {agrees ? 'the same' : 'differs'}.
        </figcaption>
      )}
    </figure>
  )
}
