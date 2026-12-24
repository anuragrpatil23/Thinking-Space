import { type ReactNode } from 'react'
import { usePlotArea, useXAxisScale, useYAxisScale } from 'recharts'
import { chartColorBlock } from '@/components/lego_blocks/units/ui/ChartCanvasBlock'
import type { ChartEdgeBlock, ChartStripBlock, ChartStripItemBlock } from '@/components/lego_blocks/units/ui/ChartBlock'
import { chartEdgePlacesBlock, chartNotesShownBlock, chartStripRoomBlock } from '@/services/lego_blocks/units/chartEdgeBlock'

// What stands around a ChartBlock's plot: words at its right edge, and a row of marks under it.
// Part of the drawing half: only ChartCanvasBlock imports it.

const INK = 'hsl(var(--muted-foreground))'
const CARD = 'hsl(var(--card))'
const LINE = 15
/** Under this width of the whole chart, the edge keeps its amounts and drops their notes. */
export const CHART_NARROW_BLOCK = 520
/** How much room the words at the edge take. */
export const chartEdgeWidthBlock = (isNarrow: boolean) => (isNarrow ? 66 : 112)
/** The room between the plot and the words under it, for the row of marks. */
export const CHART_STRIP_HEIGHT_BLOCK = 40

const isOneLine = ({ label, note = '' }: ChartEdgeBlock) => (label.length + note.length) * 6.4 < 106

/** Words at the right edge, each at its amount; the first in the list keep their place, the rest make way. */
export function ChartEdgeWordsBlock({ items, isNarrow, isDark, fontSize }: { items: ChartEdgeBlock[]; isNarrow: boolean; isDark: boolean; fontSize: number }) {
  const plot = usePlotArea()
  const x = useXAxisScale()
  const y = useYAxisScale()
  if (!plot || !x || !y) return null
  const shown = items.flatMap((item) => {
    const at = y(item.y)
    const lines = !item.note || isNarrow ? [item.label] : item.filled ? [item.label, item.note] : isOneLine(item) ? [`${item.label} ${item.note}`] : [item.label, item.note]
    return at === undefined || at < plot.y - 1 || at > plot.y + plot.height + 1 ? [] : [{ item, at, lines, height: lines.length * LINE + (item.filled ? 7 : 0) }]
  })
  const places = chartEdgePlacesBlock(shown, plot.y - 17, plot.y + plot.height + 10)
  const right = plot.x + plot.width
  return (
    <g fontSize={fontSize} pointerEvents="none">
      {shown.map(({ item, at, lines, height }, index) => {
        const middle = places[index]
        const color = item.color ? chartColorBlock(item.color, isDark) : INK
        const from = item.from === undefined ? undefined : x(item.from)
        const top = (middle ?? at) - height / 2
        const wide = Math.max(46, item.label.length * 6.9 + 14)
        return (
          <g key={item.key ?? item.label}>
            {from !== undefined && <line x1={from} x2={right} y1={at} y2={at} stroke={INK} strokeOpacity={0.6} strokeDasharray="2 3" />}
            {middle !== null && item.filled && <rect x={right + 4} y={top} width={wide} height={LINE + 7} rx={6} fill={color} />}
            {middle !== null && lines.map((words, line) => (
              <text
                key={words}
                x={item.filled && line === 0 ? right + 4 + wide / 2 : right + 8}
                y={top + (item.filled ? (line === 0 ? 15 : 33) : 11.5 + line * LINE)}
                textAnchor={item.filled && line === 0 ? 'middle' : 'start'}
                fill={item.filled && line === 0 ? CARD : item.filled ? INK : color}
                fontWeight={item.filled && line === 0 ? 600 : undefined}
              >
                {words}
              </text>
            ))}
          </g>
        )
      })}
    </g>
  )
}

/** What the pointer is on in the row of marks: the thing, and where it stands in the chart. */
export interface ChartHeldBlock { item: ChartStripItemBlock; x: number; top: number; bottom: number; width: number }

/** A row of marks between the plot and its axis words: what happened, on its day. */
export function ChartStripMarksBlock({ strip, isDark, fontSize, onHold }: { strip: ChartStripBlock; isDark: boolean; fontSize: number; onHold: (held: ChartHeldBlock | null) => void }): ReactNode {
  const plot = usePlotArea()
  const scale = useXAxisScale()
  if (!plot || !scale) return null
  const right = plot.x + plot.width
  const shown = strip.items.flatMap((item) => {
    const x = scale(item.x)
    return x === undefined || x < plot.x - 1 || x > right + 1 ? [] : [{ item, x }]
  }).sort((a, b) => a.x - b.x)
  const room = chartStripRoomBlock(shown.map(({ x }) => x))
  // Dots of one kind have no letters to lose: each note is written where it has room.
  const areDots = shown.every(({ item }) => !item.mark)
  const noted = shown.filter(({ item }) => item.note)
  const isRoomy = chartNotesShownBlock(noted.map(({ item, x }) => ({ at: x, width: item.note!.length * fontSize * 0.6 })))
  const written = new Set(areDots ? noted.filter((_, index) => isRoomy[index]) : room === 'full' ? noted : [])
  const top = plot.y + plot.height
  return (
    <g fontSize={fontSize}>
      {shown.length > 0 && <text x={plot.x - 8} y={top + 17} textAnchor="end" fill={INK}>{strip.label}</text>}
      {shown.map((one, index) => {
        const { item, x } = one
        // Each one's reach goes half way to its neighbours, and no further than a thumb needs.
        const left = Math.max(x - 22, index > 0 ? (shown[index - 1].x + x) / 2 : -Infinity)
        const end = Math.min(x + 22, index < shown.length - 1 ? (x + shown[index + 1].x) / 2 : Infinity)
        const hold = () => onHold({ item, x, top: plot.y, bottom: top, width: right })
        return (
          <g key={`${item.x}-${index}`} role="img" aria-label={item.name} onPointerEnter={hold} onPointerDown={hold} onPointerLeave={() => onHold(null)}>
            <rect x={left} y={top + 1} width={end - left} height={CHART_STRIP_HEIGHT_BLOCK} fill="transparent" />
            {areDots || room === 'dots'
              ? <circle cx={x} cy={top + 13} r={areDots ? 4 : 3} fill={item.color && areDots ? chartColorBlock(item.color, isDark) : INK} fillOpacity={areDots ? 0.8 : 1} />
              : (
                <>
                  <circle cx={x} cy={top + 13} r={8.5} fill="hsl(var(--muted))" />
                  <text x={x} y={top + 16.5} textAnchor="middle" fontSize={10} fontWeight={600} fill={INK}>{item.mark}</text>
                </>
              )}
            {written.has(one) && <text x={x} y={top + (areDots ? 30 : 34)} textAnchor="middle" fill={item.color && !areDots ? chartColorBlock(item.color, isDark) : INK}>{item.note}</text>}
          </g>
        )
      })}
    </g>
  )
}

/** The card and the hairline for the mark the pointer is on, on the side that has room. */
export function ChartHeldCardBlock({ held, children }: { held: ChartHeldBlock; children: ReactNode }) {
  const isRight = held.x > held.width / 2
  return (
    <div className="pointer-events-none !inset-0 absolute" aria-hidden="true">
      <div className="absolute border-l border-dashed border-muted-foreground" style={{ left: held.x, top: held.top, height: held.bottom - held.top }} />
      <div className="absolute" style={{ top: held.top, ...(isRight ? { right: `calc(100% - ${held.x - 12}px)` } : { left: held.x + 12 }) }}>{children}</div>
    </div>
  )
}
