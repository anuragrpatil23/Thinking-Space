// Loss (or accuracy) over training, one line per area in its own colour, on a
// log step axis so the fast early fall and the slow late one both show. A
// floor line marks the lowest the loss can go, and a dashed line where it
// starts (knowing nothing); a cursor marks the step shown. A click picks the
// nearest step. The drawing fills the width it is given; what the floor and
// the dashed line mean is said in a line under it, clear of the axes.
import { useState } from 'react'
import { logStepXBlock, formatCountBlock } from '@/services/lego_blocks/units/trainingPictureMathBlock'

export interface AreaLossSeriesBlock { key: string; colour: string; points: [number, number][] }
export interface AreaLossLineBlock { value: number; label: string }
export interface AreaLossCurveBlockProps {
  series: AreaLossSeriesBlock[]
  lastStep: number
  yMax: number
  yMin?: number
  floor?: AreaLossLineBlock | null
  ceiling?: AreaLossLineBlock | null
  cursorStep: number
  yLabel: string
  formatY?: (v: number) => string
  onPickStep?: (step: number) => void
  width?: number
  height?: number
}

export default function AreaLossCurveBlock({ series, lastStep, yMax, yMin = 0, floor, ceiling, cursorStep, yLabel, formatY = v => v.toFixed(1), onPickStep, width = 520, height = 220 }: AreaLossCurveBlockProps) {
  const [hover, setHover] = useState<string | null>(null)
  const left = 36, right = width - 122, top = 18, bottom = height - 22
  const x = (step: number) => left + logStepXBlock(step, lastStep) * (right - left)
  const y = (v: number) => bottom - ((Math.min(yMax, Math.max(yMin, v)) - yMin) / (yMax - yMin)) * (bottom - top)
  const decades: number[] = []
  for (let d = 1; d <= lastStep; d *= 10) decades.push(d)
  const yTicks = Array.from({ length: 5 }, (_, i) => yMin + ((yMax - yMin) * i) / 4)
  const lastValue = (s: AreaLossSeriesBlock) => {
    let v = s.points[0]?.[1] ?? 0
    for (const [step, value] of s.points) { if (step > cursorStep) break; v = value }
    return v
  }
  const labels = series.map(s => ({ s, v: lastValue(s) })).sort((a, b) => y(a.v) - y(b.v))
  let prev = -Infinity
  const labelY = labels.map(l => { const at = Math.max(y(l.v), prev + 11); prev = at; return { ...l, at } })

  return (
    <div>
    <svg
      width="100%" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${yLabel} per area over training`} className="text-foreground"
      onClick={e => {
        if (!onPickStep) return
        const box = (e.currentTarget as SVGSVGElement).getBoundingClientRect()
        const t = ((e.clientX - box.left) * (width / box.width) - left) / (right - left)
        if (t >= 0 && t <= 1) onPickStep(Math.round(Math.pow(lastStep + 1, t) - 1))
      }}
      style={{ cursor: onPickStep ? 'pointer' : undefined }}
    >
      {yTicks.map(t => (
        <g key={t}>
          <line x1={left} y1={y(t)} x2={right} y2={y(t)} stroke="currentColor" strokeOpacity={0.08} />
          <text x={left - 4} y={y(t) + 3.5} textAnchor="end" fontSize={10} className="fill-muted-foreground font-mono">{formatY(t)}</text>
        </g>
      ))}
      <text x={left} y={top - 7} fontSize={10} className="fill-muted-foreground font-sans">{yLabel}</text>
      {[0, ...decades].map(d => (
        <g key={d}>
          <line x1={x(d)} y1={bottom} x2={x(d)} y2={bottom + 4} stroke="currentColor" strokeOpacity={0.4} />
          <text x={x(d)} y={bottom + 15} textAnchor="middle" fontSize={10} className="fill-muted-foreground font-mono">{formatCountBlock(d)}</text>
        </g>
      ))}
      {ceiling && <g><line x1={left} y1={y(ceiling.value)} x2={right} y2={y(ceiling.value)} stroke="currentColor" strokeOpacity={0.45} strokeDasharray="5 4" /></g>}
      {floor && <g><line x1={left} y1={y(floor.value)} x2={right} y2={y(floor.value)} stroke="currentColor" strokeWidth={2} strokeOpacity={0.8} /></g>}
      {series.map(s => (
        <path
          key={s.key}
          d={s.points.map(([step, v], i) => `${i ? 'L' : 'M'}${x(step).toFixed(1)},${y(v).toFixed(1)}`).join('')}
          fill="none" stroke={s.colour} strokeWidth={hover === s.key ? 2.6 : 1.5} strokeOpacity={hover && hover !== s.key ? 0.2 : 0.95}
          onMouseEnter={() => setHover(s.key)} onMouseLeave={() => setHover(null)}
        />
      ))}
      <line x1={x(cursorStep)} y1={top} x2={x(cursorStep)} y2={bottom} stroke="currentColor" strokeOpacity={0.6} />
      {labelY.map(({ s, v, at }) => (
        <g key={s.key} onMouseEnter={() => setHover(s.key)} onMouseLeave={() => setHover(null)}>
          <text x={right + 4} y={at + 3.5} fontSize={10.5} fill={s.colour} fontWeight={hover === s.key ? 700 : 500} className="font-sans">{s.key} {formatY(v)}</text>
        </g>
      ))}
    </svg>
    <p className="mt-1 font-sans text-[11px] leading-snug text-muted-foreground">
      Along the bottom: the training step, each mark ten times the one before.
      {floor && <> Thick line: {floor.label}.</>}
      {ceiling && <> Dashed line: {ceiling.label}.</>}
    </p>
    </div>
  )
}
