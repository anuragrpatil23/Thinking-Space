// Log, drawn as a ladder: each rung down divides the share by e (100%, 36.8%,
// 13.5%, ...), and a part rung is part of a division. The right piece's share
// is read off as rungs down, which is its loss. A second marker can show where
// the counted share sits, the floor this position can reach.
import { choosingAmongBlock, formatShareBlock, ladderRungsBlock } from '@/services/lego_blocks/units/trainingPictureMathBlock'

export interface LogLadderBlockProps {
  /** Rungs down of the guess: −ln of the right piece's guessed share. */
  loss: number | null
  /** Rungs down of the counted share, when known. */
  floor?: number | null
  height?: number
  width?: number
  /** Most rungs drawn; a loss below them is drawn at the bottom with an arrow. */
  maxRungs?: number
  colour?: string
}

export default function LogLadderBlock({ loss, floor = null, height = 220, width = 190, maxRungs = 8, colour = '#0284c7' }: LogLadderBlockProps) {
  const deepest = Math.max(3, Math.min(maxRungs, Math.ceil(Math.max(loss ?? 0, floor ?? 0) + 0.25)))
  const rungs = ladderRungsBlock(deepest)
  const top = 12
  const bottom = height - 12
  const y = (k: number) => top + (Math.min(k, deepest) / deepest) * (bottom - top)
  const railL = 44, railR = 74
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label="The log ladder" className="text-foreground">
      <line x1={railL} y1={top} x2={railL} y2={bottom} stroke="currentColor" strokeOpacity={0.55} strokeWidth={1.5} />
      <line x1={railR} y1={top} x2={railR} y2={bottom} stroke="currentColor" strokeOpacity={0.55} strokeWidth={1.5} />
      {rungs.map(r => (
        <g key={r.k}>
          <line x1={railL} y1={y(r.k)} x2={railR} y2={y(r.k)} stroke="currentColor" strokeOpacity={0.55} strokeWidth={1.5} />
          <text x={railL - 6} y={y(r.k) + 4} textAnchor="end" fontSize={10.5} className="fill-muted-foreground font-mono">{r.share >= 0.001 ? formatShareBlock(r.share) : `${(r.share * 100).toPrecision(1)}%`}</text>
        </g>
      ))}
      {floor !== null && floor >= 0 && (
        <g>
          <line x1={railL - 2} y1={y(floor)} x2={railR + 2} y2={y(floor)} stroke="currentColor" strokeDasharray="3 2" strokeWidth={1.5} />
          <text x={railR + 6} y={y(floor) + (loss !== null && Math.abs(y(floor) - y(loss)) < 30 ? 32 : 4)} fontSize={10.5} className="fill-muted-foreground font-sans">counted {formatShareBlock(Math.exp(-floor))}</text>
        </g>
      )}
      {loss !== null && (
        <g>
          <circle cx={(railL + railR) / 2} cy={y(loss)} r={6} fill={colour} />
          {loss > deepest && <path d={`M${(railL + railR) / 2 - 5},${bottom + 3} l5,6 l5,-6`} fill="none" stroke={colour} strokeWidth={1.5} />}
          <text x={railR + 6} y={y(loss) + 4} fontSize={12} fontWeight={600} fill={colour} className="font-sans">loss {loss.toFixed(2)}</text>
          <text x={railR + 6} y={y(loss) + 18} fontSize={10.5} className="fill-muted-foreground font-sans">like 1 in {choosingAmongBlock(loss) < 100 ? choosingAmongBlock(loss).toFixed(1) : Math.round(choosingAmongBlock(loss)).toLocaleString('en-US')}</text>
        </g>
      )}
    </svg>
  )
}
