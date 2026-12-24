import { useId } from 'react'
import { usePlotArea, useXAxisScale, useYAxisScale } from 'recharts'
import { chartColorBlock } from '@/components/lego_blocks/units/ui/ChartCanvasBlock'
import type { ChartCalloutBlock, ChartSpanBlock } from '@/components/lego_blocks/units/ui/ChartBlock'
import { chartCalloutPlacesBlock, chartSpanWordsPlaceBlock, type ChartBoxBlock } from '@/services/lego_blocks/units/chartEdgeBlock'

// Blocks of a given width behind a ChartBlock's lines, and dots with words of their own in front.
// Part of the drawing half: only ChartCanvasBlock imports it.

const INK = 'hsl(var(--muted-foreground))'
const WORDS = 'hsl(var(--foreground))'
const CARD = 'hsl(var(--card))'
const HALO = { stroke: CARD, strokeWidth: 4, strokeLinejoin: 'round', paintOrder: 'stroke' } as const
const wide = (words: string, size: number) => words.length * size * 0.56

type Scale = (value: string | number) => number | undefined

/** Where a block stands on screen; null when it is out of the chart. */
function placeOf(span: ChartSpanBlock, x: Scale, y: Scale, plot: { x: number; width: number }) {
  const [from, to] = [x(span.x[0]), x(span.x[1])]
  const [low, high] = [y(Math.min(...span.y)), y(Math.max(...span.y))]
  if (from === undefined || to === undefined || low === undefined || high === undefined) return null
  const [left, right] = [Math.max(plot.x, from + 1.5), Math.min(plot.x + plot.width, to - 1.5)]
  return right <= left ? null : { left, right, top: high + 0.75, width: right - left, height: Math.max(1, low - high - 1.5) }
}

/** Blocks from one place on the bottom axis to another, each from one amount to another. */
export function ChartSpansBlock({ spans, isDark }: { spans: ChartSpanBlock[]; isDark: boolean }) {
  const plot = usePlotArea()
  const x = useXAxisScale()
  const y = useYAxisScale()
  const id = useId().replace(/:/g, '')
  if (!plot || !x || !y) return null
  return (
    <g pointerEvents="none">
      {spans.map((span) => {
        const at = placeOf(span, x, y, plot)
        if (!at || span.y[0] === span.y[1]) return null
        const color = chartColorBlock(span.color, isDark)
        const pattern = `${id}-${span.key.replace(/[^\w-]/g, '')}`
        return (
          <g key={span.key}>
            {span.hatched && (
              <pattern id={pattern} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <rect width="6" height="6" fill={color} opacity={0.13} />
                <line x1="0" y1="0" x2="0" y2="6" stroke={color} strokeWidth={2.2} opacity={0.55} />
              </pattern>
            )}
            <rect x={at.left} y={at.top} width={at.width} height={at.height} rx={Math.min(3, at.height / 2)} fill={span.hatched ? `url(#${pattern})` : color} stroke={span.hatched ? color : 'none'} strokeOpacity={0.5} />
          </g>
        )
      })}
    </g>
  )
}

interface SpanWords { key: string; words: string; box: ChartBoxBlock; color?: ChartSpanBlock['words']; isTitle: boolean }

/** The blocks' titles and names, each where the chart's line leaves it room. */
function spanWordsOf(spans: ChartSpanBlock[], x: Scale, y: Scale, plot: { x: number; y: number; width: number }, line: Array<{ x: number; y: number }>, fontSize: number): SpanWords[] {
  const out: SpanWords[] = []
  const put = (one: Omit<SpanWords, 'box'>, block: { left: number; right: number }, top: number) => {
    const box = chartSpanWordsPlaceBlock(block, { top, width: wide(one.words, fontSize) * 1.08, height: fontSize + 3 }, line, out.map(({ box }) => box), { isTitle: one.isTitle, top: plot.y - 14 })
    if (box) out.push({ ...one, box })
  }
  const placed = spans.flatMap((span) => { const at = placeOf(span, x, y, plot); return at ? [{ span, at }] : [] })
  for (const { span, at } of placed) {
    const title = typeof span.title === 'string' ? span.title : span.title?.find(words => wide(words, fontSize) * 1.08 <= at.width)
    // Longer than its block, it runs on over the next one, or back from the chart's edge
    if (title) put({ key: `${span.key}-title`, words: title, isTitle: true }, { left: Math.min(at.left, plot.x + plot.width - wide(title, fontSize) * 1.08), right: Math.max(at.right, at.left + wide(title, fontSize) * 1.08) }, at.top - fontSize - 8)
  }
  for (const { span, at } of placed) {
    if (span.label && at.height >= fontSize + 5 && at.width >= wide(span.label, fontSize) + 16) put({ key: span.key, words: span.label, color: span.words, isTitle: false }, { left: at.left + 8, right: at.right - 8 }, at.top + (at.height - fontSize - 3) / 2)
  }
  return out
}

/** What is written in the chart, in front of its lines: over and in its blocks, and beside its dots an amount with what it stands for. */
export function ChartCalloutsBlock({ callouts, spans, line, isDark, fontSize }: { callouts: ChartCalloutBlock[]; spans: ChartSpanBlock[]; /** The chart's own line, which the words keep clear of. */ line: Array<{ x: string | number; y: number }>; isDark: boolean; fontSize: number }) {
  const plot = usePlotArea()
  const x = useXAxisScale()
  const y = useYAxisScale()
  if (!plot || !x || !y) return null
  const points = line.flatMap((point) => {
    const [at, up] = [x(point.x), y(point.y)]
    return at === undefined || up === undefined ? [] : [{ x: at, y: up }]
  })
  const spanWords = spanWordsOf(spans, x, y, plot, points, fontSize)
  const shown = callouts.flatMap((callout) => {
    const [at, up] = [x(callout.x), y(callout.y)]
    return at === undefined || up === undefined ? [] : [{ callout, x: at, y: up, width: Math.max(wide(callout.label, fontSize + 1) * 1.06, wide(callout.note ?? '', fontSize)), height: callout.note ? fontSize * 2 + 9 : fontSize + 5 }]
  })
  const places = chartCalloutPlacesBlock(shown, { left: plot.x, top: plot.y - 12, width: plot.width, height: plot.height + 12 }, points, spanWords.map(({ box }) => box))
  return (
    <g pointerEvents="none">
      {spanWords.map(({ key, words, box, color, isTitle }) => (
        <text key={key} x={box.left} y={box.top + fontSize} fontSize={fontSize} fontWeight={isTitle ? 600 : undefined} fill={color ? chartColorBlock(color, isDark) : WORDS} {...(isTitle ? HALO : {})}>{words}</text>
      ))}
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
