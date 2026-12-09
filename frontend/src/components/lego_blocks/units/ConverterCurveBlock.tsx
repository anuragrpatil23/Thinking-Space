// e^score, drawn as a converter curve: any score goes in along the bottom, a
// positive height comes out. Each piece is a dot on the score line and a
// stem up to the curve; the heights, divided by their total, are the shares.
import { converterCurveBlock } from '@/services/lego_blocks/units/trainingPictureMathBlock'

export interface ConverterCurvePointBlock { score: number; label: string; colour: string; right?: boolean }
export interface ConverterCurveBlockProps {
  points: ConverterCurvePointBlock[]
  width?: number
  height?: number
  /** Lowest score on the axis. */
  from?: number
}

export default function ConverterCurveBlock({ points, width = 300, height = 190, from = -6 }: ConverterCurveBlockProps) {
  const to = Math.max(2, ...points.map(p => p.score))
  const left = 28, right = width - 10, top = 10, base = height - 26
  const maxH = Math.exp(to)
  const sx = (s: number) => left + ((Math.max(s, from) - from) / (to - from)) * (right - left)
  const sy = (h: number) => base - (h / maxH) * (base - top)
  const curve = converterCurveBlock(from, to, 90).map(([s, h], i) => `${i ? 'L' : 'M'}${sx(s).toFixed(1)},${sy(h).toFixed(1)}`).join('')
  const ticks = Array.from({ length: Math.floor(to) - Math.ceil(from) + 1 }, (_, i) => Math.ceil(from) + i).filter(t => t % 2 === 0)
  const total = points.reduce((a, p) => a + Math.exp(p.score), 0)
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Scores turned into heights by e to the score" className="text-foreground">
      <line x1={left} y1={base} x2={right} y2={base} stroke="currentColor" strokeOpacity={0.4} />
      {ticks.map(t => (
        <g key={t}>
          <line x1={sx(t)} y1={base} x2={sx(t)} y2={base + 4} stroke="currentColor" strokeOpacity={0.4} />
          <text x={sx(t)} y={base + 15} textAnchor="middle" fontSize={10} className="fill-muted-foreground font-mono">{t}</text>
        </g>
      ))}
      <text x={right} y={height - 1} textAnchor="end" fontSize={10} className="fill-muted-foreground font-sans">score</text>
      <text x={left - 4} y={top + 8} textAnchor="end" fontSize={10} className="fill-muted-foreground font-sans">e^s</text>
      <path d={curve} fill="none" stroke="currentColor" strokeOpacity={0.7} strokeWidth={1.5} />
      {points.map((p, i) => {
        const h = Math.exp(p.score)
        return (
          <g key={i}>
            <line x1={sx(p.score)} y1={base} x2={sx(p.score)} y2={sy(h)} stroke={p.colour} strokeWidth={p.right ? 2.5 : 1.25} strokeOpacity={0.9} />
            <circle cx={sx(p.score)} cy={base} r={p.right ? 3.5 : 2.5} fill={p.colour} />
            {(p.right || h / total > 0.08) && (
              <text x={sx(p.score)} y={sy(h) - 4} textAnchor="middle" fontSize={10.5} fontWeight={p.right ? 700 : 400} className="fill-foreground font-mono">{p.label}</text>
            )}
          </g>
        )
      })}
    </svg>
  )
}
