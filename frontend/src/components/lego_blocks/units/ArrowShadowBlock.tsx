// Arrows too long to draw, shown by their shadow in 3D: each point is one
// arrow's shadow on three fixed directions. Drag to turn. One arrow can be
// drawn from the centre (an output arrow), with its shadow dropped onto
// another (the dot product), and the picture always says how much of the
// arrows' spread the three directions hold. Plain SVG: a few hundred points
// redraw only when the data or the turn changes.
import { useMemo, useRef, useState } from 'react'
import { projectArrowBlock, shadowOnBlock } from '@/services/lego_blocks/units/trainingPictureMathBlock'

export interface ArrowShadowPointBlock { at: [number, number, number]; colour: string; label?: string; strong?: boolean }
export interface ArrowShadowBlockProps {
  points: ArrowShadowPointBlock[]
  /** An arrow drawn from the centre. */
  arrow?: { at: [number, number, number]; colour: string; label: string } | null
  /** Index into points: the arrow's shadow is dropped onto this point's arrow. */
  shadowOnto?: number | null
  /** Share of the spread the three directions hold, said under the drawing. */
  held: number
  size?: number
  /** Radius the view is scaled to; by default the farthest point. */
  radius?: number
}

export default function ArrowShadowBlock({ points, arrow = null, shadowOnto = null, held, size = 260, radius }: ArrowShadowBlockProps) {
  const [turn, setTurn] = useState({ yaw: 0.6, pitch: 0.35 })
  const drag = useRef<{ x: number; y: number; yaw: number; pitch: number } | null>(null)
  // Scaled to the pieces; a longer output arrow runs off the edge, and its true length is said underneath.
  const r = radius ?? Math.max(1e-9, ...points.map(p => Math.hypot(...p.at)))
  const scale = (size / 2 - 14) / r
  const c = size / 2
  const placed = useMemo(() => points
    .map((p, i) => ({ p, i, s: projectArrowBlock(p.at, turn.yaw, turn.pitch) }))
    .sort((a, b) => a.s[2] - b.s[2]), [points, turn])
  const to2d = (v: [number, number, number]) => { const s = projectArrowBlock(v, turn.yaw, turn.pitch); return [c + s[0] * scale, c - s[1] * scale] as const }
  const axes: [number, number, number][] = [[r, 0, 0], [0, r, 0], [0, 0, r]]
  const target = shadowOnto !== null ? points[shadowOnto] : null
  const shadow = arrow && target ? shadowOnBlock(arrow.at, target.at) : null

  return (
    <figure className="m-0">
      <svg
        overflow="hidden"
        width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label="The arrows' shadow in 3D; drag to turn"
        className="cursor-grab touch-none select-none text-foreground active:cursor-grabbing"
        onPointerDown={e => { (e.target as Element).setPointerCapture?.(e.pointerId); drag.current = { x: e.clientX, y: e.clientY, ...turn } }}
        onPointerMove={e => {
          const d = drag.current
          if (!d) return
          setTurn({ yaw: d.yaw + (e.clientX - d.x) * 0.01, pitch: Math.max(-1.4, Math.min(1.4, d.pitch + (e.clientY - d.y) * 0.01)) })
        }}
        onPointerUp={() => { drag.current = null }}
        onPointerCancel={() => { drag.current = null }}
      >
        {axes.map((a, i) => { const [x, y] = to2d(a); const [x0, y0] = to2d([-a[0], -a[1], -a[2]]); return <line key={i} x1={x0} y1={y0} x2={x} y2={y} stroke="currentColor" strokeOpacity={0.15} /> })}
        {placed.map(({ p, i, s }) => (
          <circle key={i} cx={c + s[0] * scale} cy={c - s[1] * scale} r={p.strong ? 3.6 : 2} fill={p.colour} fillOpacity={p.strong ? 0.95 : 0.4} />
        ))}
        {placed.filter(({ p }) => p.strong && p.label).map(({ p, i, s }) => (
          <text key={`t${i}`} x={c + s[0] * scale + 5} y={c - s[1] * scale - 4} fontSize={11} fontWeight={600} className="fill-foreground font-mono" style={{ pointerEvents: 'none' }}>{p.label}</text>
        ))}
        {target && <line x1={c} y1={c} x2={to2d(target.at)[0]} y2={to2d(target.at)[1]} stroke={target.colour} strokeWidth={1.5} strokeDasharray="4 3" />}
        {arrow && (() => {
          const [x, y] = to2d(arrow.at)
          const ang = Math.atan2(y - c, x - c)
          return (
            <g>
              <line x1={c} y1={c} x2={x} y2={y} stroke={arrow.colour} strokeWidth={2.5} />
              <path d={`M${x},${y} l${-9 * Math.cos(ang - 0.4)},${-9 * Math.sin(ang - 0.4)} M${x},${y} l${-9 * Math.cos(ang + 0.4)},${-9 * Math.sin(ang + 0.4)}`} stroke={arrow.colour} strokeWidth={2.5} fill="none" />
              <text x={x + 6} y={y + 12} fontSize={11} fontWeight={600} fill={arrow.colour} className="font-sans">{arrow.label}</text>
              {shadow && (() => {
                const [fx, fy] = to2d(shadow.foot)
                return <g><line x1={x} y1={y} x2={fx} y2={fy} stroke={arrow.colour} strokeOpacity={0.6} strokeDasharray="2 2" /><circle cx={fx} cy={fy} r={3.5} fill={arrow.colour} /></g>
              })()}
            </g>
          )
        })()}
      </svg>
      <figcaption className="mt-1 max-w-[260px] font-sans text-[11px] leading-snug text-muted-foreground">
        Shadows on 3 fixed directions, holding {Math.round(held * 100)}% of the arrows' spread; the rest is not shown. Drag to turn.
        {arrow && ` Output arrow ${Math.hypot(...arrow.at).toFixed(1)} long against pieces up to ${r.toFixed(1)}.`}{shadow && ` Its shadow on the right piece's arrow: ${shadow.length.toFixed(2)}.`}
      </figcaption>
    </figure>
  )
}
