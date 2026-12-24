import { useId } from 'react'
import { usePlotArea, useXAxisScale, useYAxisScale } from 'recharts'
import { chartColorBlock } from '@/components/lego_blocks/units/ui/ChartCanvasBlock'
import type { ChartCalloutBlock, ChartSpanBlock } from '@/components/lego_blocks/units/ui/ChartBlock'
import { chartCalloutPlacesBlock } from '@/services/lego_blocks/units/chartEdgeBlock'

// Blocks of a given width behind a ChartBlock's lines, and dots with words of their own in front.
// Part of the drawing half: only ChartCanvasBlock imports it.

const INK = 'hsl(var(--muted-foreground))'
const WORDS = 'hsl(var(--foreground))'
const CARD = 'hsl(var(--card))'
const HALO = { stroke: CARD, strokeWidth: 4, strokeLinejoin: 'round', paintOrder: 'stroke' } as const
const wide = (words: string, size: number) => words.length * size * 0.56

/** Blocks from one place on the bottom axis to another, each from one amount to another. */
export function ChartSpansBlock({ spans, isDark, fontSize }: { spans: ChartSpanBlock[]; isDark: boolean; fontSize: number }) {
  const plot = usePlotArea()
  const x = useXAxisScale()
  const y = useYAxisScale()
  const id = useId().replace(/:/g, '')
  if (!plot || !x || !y) return null
  const right = plot.x + plot.width
  return (
    <g fontSize={fontSize} pointerEvents="none">
      {spans.map((span) => {
        const [from, to] = [x(span.x[0]), x(span.x[1])]
        const [low, high] = [y(Math.min(...span.y)), y(Math.max(...span.y))]
        if (from === undefined || to === undefined || low === undefined || high === undefined) return null
        const [left, end] = [Math.max(plot.x, from + 1.5), Math.min(right, to - 1.5)]
        const [width, height] = [end - left, Math.max(1, low - high - 1.5)]
        if (width <= 0) return null
        const color = chartColorBlock(span.color, isDark)
        const pattern = `${id}-${span.key.replace(/[^\w-]/g, '')}`
        const isTitleRight = span.title !== undefined && left + wide(span.title, fontSize) > right
        return (
          <g key={span.key}>
            {span.hatched && (
              <pattern id={pattern} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <rect width="6" height="6" fill={color} opacity={0.13} />
                <line x1="0" y1="0" x2="0" y2="6" stroke={color} strokeWidth={2.2} opacity={0.55} />
              </pattern>
            )}
            <rect x={left} y={high + 0.75} width={width} height={height} rx={Math.min(3, height / 2)} fill={span.hatched ? `url(#${pattern})` : color} stroke={span.hatched ? color : 'none'} strokeOpacity={0.5} />
            {span.label && height >= fontSize + 5 && width >= wide(span.label, fontSize) + 14 && (
              <text x={left + 8} y={high + height / 2 + fontSize * 0.36} fill={span.words ? chartColorBlock(span.words, isDark) : WORDS}>{span.label}</text>
            )}
            {span.title && (!span.titleFits || width >= wide(span.title, fontSize)) && (
              <text x={isTitleRight ? end : left} y={high - 6} textAnchor={isTitleRight ? 'end' : 'start'} fontWeight={600} fill={WORDS} {...HALO}>{span.title}</text>
            )}
          </g>
        )
      })}
    </g>
  )
}

/** Dots that say what they are: an amount, and under it what it stands for. */
export function ChartCalloutsBlock({ callouts, line, isDark, fontSize }: { callouts: ChartCalloutBlock[]; /** The chart's own line, which the words keep clear of. */ line: Array<{ x: string | number; y: number }>; isDark: boolean; fontSize: number }) {
  const plot = usePlotArea()
  const x = useXAxisScale()
  const y = useYAxisScale()
  if (!plot || !x || !y) return null
  const shown = callouts.flatMap((callout) => {
    const [at, up] = [x(callout.x), y(callout.y)]
    return at === undefined || up === undefined ? [] : [{ callout, x: at, y: up, width: Math.max(wide(callout.label, fontSize + 1) * 1.06, wide(callout.note ?? '', fontSize)), height: callout.note ? fontSize * 2 + 9 : fontSize + 5 }]
  })
  const places = chartCalloutPlacesBlock(shown, { left: plot.x, top: plot.y - 12, width: plot.width, height: plot.height + 12 }, line.flatMap((point) => {
    const [at, up] = [x(point.x), y(point.y)]
    return at === undefined || up === undefined ? [] : [{ x: at, y: up }]
  }))
  return (
    <g pointerEvents="none">
      {shown.map(({ callout, x: at, y: up }, index) => {
        const box = places[index]
        const edge = box && (box.side === 'left' ? box.left + box.width : box.left)
        const anchor = box?.side === 'left' ? 'end' : 'start'
        return (
          <g key={callout.key}>
            {box?.isFar && <line x1={at} y1={up} x2={edge! + (box.side === 'left' ? 2 : -2)} y2={box.top + (box.top > up ? 6 : box.height - 6)} stroke={INK} strokeOpacity={0.7} />}
            <circle cx={at} cy={up} r={5} fill={chartColorBlock(callout.color, isDark)} stroke={CARD} strokeWidth={2} />
            {box && <text x={edge!} y={box.top + fontSize + 1} textAnchor={anchor} fontSize={fontSize + 1} fontWeight={600} fill={WORDS} {...HALO}>{callout.label}</text>}
            {box && callout.note && <text x={edge!} y={box.top + fontSize * 2 + 5} textAnchor={anchor} fontSize={fontSize} fill={INK} {...HALO}>{callout.note}</text>}
          </g>
        )
      })}
    </g>
  )
}
