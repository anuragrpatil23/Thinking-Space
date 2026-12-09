// A slope, drawn as a rise-over-run triangle: a small nudge along the bottom,
// how far the loss moves up the side. Several triangles in a row are the chain
// rule, one after another along the way back. Triangles share one scale for
// the rise, on a log scale when the sizes span many tens, said under them.
export interface SlopeTriangleBlock { label: string; slope: number; note?: string; colour?: string }
export interface SlopeTrianglesBlockProps {
  triangles: SlopeTriangleBlock[]
  /** Draw the rise on a log scale (sizes spanning many tens). */
  log?: boolean
  height?: number
  each?: number
  /** Arrows between the triangles, pointing back (right to left reads as the way back). */
  chain?: boolean
}

export default function SlopeTrianglesBlock({ triangles, log = false, height = 120, each = 74, chain = false }: SlopeTrianglesBlockProps) {
  const sizes = triangles.map(t => Math.abs(t.slope)).filter(s => s > 0)
  const max = Math.max(...sizes, 1e-12)
  const min = Math.min(...sizes, max)
  const rise = (s: number) => {
    if (!(Math.abs(s) > 0)) return 0
    if (!log || max / min < 10) return (Math.abs(s) / max) * (height - 44)
    const t = (Math.log10(Math.abs(s)) - Math.log10(min) + 0.3) / (Math.log10(max) - Math.log10(min) + 0.3)
    return Math.max(2, t * (height - 44))
  }
  const width = triangles.length * each + 48
  const base = height - 30
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Slopes as rise over run" className="text-foreground">
      {triangles.map((t, i) => {
        const x0 = 8 + i * each, x1 = x0 + each - 26
        const h = rise(t.slope)
        const colour = t.colour ?? '#0284c7'
        return (
          <g key={i}>
            <path d={`M${x0},${base} L${x1},${base} L${x1},${base - h} Z`} fill={colour} fillOpacity={0.18} stroke={colour} strokeWidth={1.25} />
            <text x={x1 + 3} y={Math.min(base - 4, base - h / 2 + 3)} fontSize={9.5} className="fill-muted-foreground font-mono">{fmt(t.slope)}</text>
            <text x={(x0 + x1) / 2} y={base + 13} textAnchor="middle" fontSize={10} className="fill-foreground font-sans">{t.label}</text>
            {t.note && <text x={(x0 + x1) / 2} y={base + 25} textAnchor="middle" fontSize={9.5} className="fill-muted-foreground font-sans">{t.note}</text>}
            {chain && i > 0 && <path d={`M${x0 - 3},${base - 8} l-12,0 m4,-4 l-4,4 l4,4`} fill="none" stroke="currentColor" strokeOpacity={0.5} />}
          </g>
        )
      })}
    </svg>
  )
}

function fmt(v: number): string {
  const a = Math.abs(v)
  if (a === 0) return '0'
  if (a >= 0.01 && a < 1000) return v.toPrecision(2)
  return v.toExponential(1)
}
