import { lazy, Suspense, useState, type ComponentType, type CSSProperties, type PointerEvent, type ReactNode } from 'react'
import { WORKSPACE_PANEL_CLASS_BLOCK } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import { cn } from '@/lib/utils'

const ChartCanvasBlock = lazy(() => import('@/components/lego_blocks/units/ui/ChartCanvasBlock'))
const DonutCanvasBlock = lazy(() => import('@/components/lego_blocks/units/ui/DonutCanvasBlock'))

/** A colour, or one for each mode. Leave a series' colour out and it takes the next of the kit's six. */
export type ChartColorBlock = string | { light: string; dark: string }

export interface ChartSeriesBlock<T extends object = ChartRowBlock> {
  /** The property of each data row this series reads. */
  key: string
  /** Its name in the legend and the tooltip. */
  label: string
  /**
   * How this one is drawn, when the chart mixes them (bars against a line of
   * the usual). Leave out for the chart's `kind`. `points`: marks with no line
   * between them.
   */
  draw?: 'line' | 'bar' | 'area' | 'points'
  color?: ChartColorBlock
  /** `step`: holds its value until the next point, for something that changes on a day. `straight`: point to point. */
  shape?: 'smooth' | 'straight' | 'step'
  /** A broken line: what is expected, assumed or compared against. */
  dash?: 'dashed' | 'dotted'
  /** Line thickness; 2 unless it should sit back. */
  width?: number
  opacity?: number
  /** An edge in the card's colour, for a line that runs over blocks. */
  halo?: boolean
  /** Small dots on a line: how big, or `false` for none. Left out, a short line has them and a long one does not. */
  dots?: number | false
  /** The mark of a `points` series. */
  mark?: 'circle' | 'square' | 'diamond'
  /** An area between this and another property of the row, instead of down to zero: above a price, below it. */
  from?: string
  /** An area that fades out downward instead of one flat tint. */
  fade?: boolean
  /** Parts of one sum, each standing on the one below: an area filled with its colour whole, a bar with a thin gap to the next part. */
  solid?: boolean
  /** Series with the same name here are piled on one another as one bar. */
  stack?: string
  /** Which corners of a bar are round. In a stack, only its top and bottom parts need any. */
  round?: 'top' | 'bottom' | 'all' | 'none'
  /** A bar's own colour or strength: gain against loss, the day shown against the rest. */
  colorOf?: (row: T) => ChartColorBlock
  opacityOf?: (row: T) => number
  /** Writes each bar's amount just past its end. */
  valueLabel?: (value: number) => string
  /** Leave a missing point as a break in this line; overrides the chart's `gaps`. */
  gaps?: boolean
}

export type ChartRowBlock = Record<string, string | number | null>

interface ChartMarkLookBlock {
  key?: string
  color?: ChartColorBlock
  /** Its words, in a corner of it. */
  label?: string
  labelAt?: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right'
  dash?: 'dashed' | 'dotted'
  opacity?: number
}

/**
 * Something drawn on the chart that is not data: a line at a day or an amount
 * ("today", "avg 40"), a shaded stretch between two days and/or two amounts (a
 * target range), or a dot where something was done.
 */
export type ChartMarkBlock =
  | ChartMarkLookBlock & { kind: 'line'; x?: string | number; y?: number }
  | ChartMarkLookBlock & { kind: 'area'; x?: [string | number, string | number]; y?: [number, number]; /** Draws its edge too. */ edge?: boolean; edgeOpacity?: number; /** Off the scale: stretch the scale to show it, or cut it off there. */ overflow?: 'extend' | 'hide' }
  /** Its `label` stands over it; with `size: 0` only the words do (a stack's total). */
  | ChartMarkLookBlock & { kind: 'dot'; x: string | number; y: number; size?: number; /** A ring, not a full dot. */ hollow?: boolean }

/** Words at the chart's right edge, level with an amount: the figure now, a target, a high. */
export interface ChartEdgeBlock {
  key?: string
  y: number
  /** The amount, as written. */
  label: string
  /** What it is, beside or under the amount; left out on a narrow chart. */
  note?: string
  color?: ChartColorBlock
  /** The one that matters most: its amount on a ground of its colour. */
  filled?: boolean
  /** A fine line to it from this place on the bottom axis (the day of the high). */
  from?: string | number
}

/** A row of small marks under the plot, each on its day: reports, meetings, anything that happened. */
export interface ChartStripBlock {
  /** One word at the left. */
  label: string
  items: ChartStripItemBlock[]
}

export interface ChartStripItemBlock {
  x: string | number
  /** One letter. Left out, a dot in `color`: for many of the same kind. */
  mark?: string
  /** A few characters under it ("+16%"); left out where they would touch. */
  note?: string
  color?: ChartColorBlock
  /** What it is, for a screen reader. */
  name: string
  /** What pointing at it says, in the kit's tooltip card. */
  tip?: ReactNode
}

/** A block behind the lines, as wide as what it stands for (a year) and as high as its amount; more on one another for its parts. */
export interface ChartSpanBlock {
  key: string
  x: [string | number, string | number]
  y: [number, number]
  color: ChartColorBlock
  /** Expected, not in yet. */
  hatched?: boolean
  /** Inside it, where there is room. */
  label?: string
  /** The colour of those words, on a dark block. */
  words?: ChartColorBlock
  /** Over it. Several, from the longest: the first that is no wider than the block, or none. */
  title?: string | string[]
}

/** A dot with words of its own: an amount, and what it stands for. */
export interface ChartCalloutBlock {
  key: string
  x: string | number
  y: number
  label: string
  note?: string
  color: ChartColorBlock
}

export interface ChartXAxisBlock {
  /** `names`: one place per row, evenly spaced (days in a row, tickers). `number` / `time`: placed by value, so gaps in time show as gaps. */
  scale?: 'names' | 'number' | 'time'
  domain?: [number, number]
  ticks?: number[]
  /**
   * With `names`: write every label (0), every second one (1), and so on. Left out, as many as fit. `even`: as
   * many as fit from the first on, evenly apart, for labels where the first of a year names it.
   */
  skip?: number | 'even'
  /** The least room between two labels. */
  minGap?: number
  /** Writes every label, on a slant: many bars with names. */
  tilt?: boolean
  /** No labels: another chart right below has the same ones. */
  hide?: boolean
  /** Room between the chart and its labels, when a bar's amount is written below zero. */
  labelGap?: number
}

export interface ChartYAxisBlock {
  /** How an amount is written on the axis, when shorter than in the tooltip ("$50K"). */
  format?: (value: number) => string
  width?: number
  ticks?: number[]
  tickCount?: number
  /** Counts of things: never writes 2.5. */
  whole?: boolean
  /** The scale's ends: an amount, `auto` for a round number past the data, or worked out from it. */
  domain?: [number | 'auto' | ((low: number) => number), number | 'auto' | ((high: number) => number)]
}

export interface ChartBlockProps<T extends object = ChartRowBlock> {
  /**
   * `line`: how something changes over time. `bar`: amounts compared across a
   * few named things, or per day/week/month. `area`: one total over time where
   * the size of the amount matters. A series' own `draw` overrides it.
   */
  kind: 'line' | 'bar' | 'area'
  /** One object per point along the bottom: `{ day: '2026-12-01', kg: 70.5 }`. */
  data: T[]
  /** The property that runs along the bottom. */
  xKey: string
  /**
   * What is drawn. Their order is their colour, so keep it the same everywhere
   * a series appears; past six, give each a `color`. All series share ONE
   * scale: two things measured in different units need two charts, never two axes.
   */
  series: Array<ChartSeriesBlock<T>>
  /** Pixels, or `fill` for the height of what it sits in. */
  height?: number | 'fill'
  /** How an amount is written on the axis and in the tooltip. */
  formatValue?: (value: number) => string
  /** How a bottom label is written (a day as "Dec 10"). */
  formatX?: (value: string | number) => string
  /** The tooltip's heading, when it says more than the axis label ("Week 12 · Mar 2024"). */
  formatXTitle?: (value: string | number) => string
  /**
   * A shaded strip across the chart between two amounts on the scale, with
   * its words in the corner: a range to stay out of ("under 80%"). One only;
   * for more, or a line or a dot, `marks`.
   */
  band?: { from: number; to: number; label: string }
  marks?: ChartMarkBlock[]
  /** Words at the right edge. The first keep their place; one that would touch another makes way. */
  edge?: ChartEdgeBlock[]
  strip?: ChartStripBlock
  spans?: ChartSpanBlock[]
  /** The first choose their place first; one without room keeps its dot and loses its words. */
  callouts?: ChartCalloutBlock[]
  /** A fixed scale (a percentage from 0 to 100) instead of one fitted to the data. */
  yDomain?: [number, number]
  x?: ChartXAxisBlock
  y?: ChartYAxisBlock
  /**
   * Leave a missing point (`null`) as a break in the line instead of joining
   * across it: for times when there was nothing to measure.
   */
  gaps?: boolean
  /** Your own tooltip body for a point, in the kit's tooltip card. `null` shows none. */
  tooltip?: (row: T) => ReactNode
  /** The tooltip stays at the top, beside the pointer: a large one does not cover what it is about. */
  tooltipOnTop?: boolean
  /** Clicking a point or its column: for a page that goes to that day or thing. */
  onPick?: (row: T) => void
  /** How bars sit: pixels between two in a group, the widest one may be, the share of each place left empty. */
  bars?: { gap?: number; maxWidth?: number; spacing?: string }
  /**
   * Draws only the chart, for a panel of your own that already has a title and
   * a legend (a ChartLegendBlock): no frame, no legend, no line under it.
   */
  bare?: boolean
  /** The faint lines across. On unless `bare`. */
  grid?: boolean
  /** Axis words a step smaller, for a chart in a narrow column. */
  small?: boolean
  className?: string
}

/**
 * A chart with the app's look built in: quiet grid, one axis, a legend when
 * there is more than one series, and a tooltip on hover. The same numbers
 * should also be reachable as a table (a DataTableBlock in another view or
 * below), for anyone who cannot read them off a picture.
 *
 * For one number, use a StatBlock; for a small trend beside a number, a
 * SparklineBlock; for shares of one whole, a DonutChartBlock.
 */
export function ChartBlock<T extends object = ChartRowBlock>({ className, ...props }: ChartBlockProps<T>) {
  const { height = 220, bare = false } = props
  const fill = height === 'fill'
  const box = { className: cn(fill && 'min-h-0 flex-1'), style: fill ? undefined : { height } }
  // `lazy` forgets the row type; the canvas only ever hands rows back to the functions they came with.
  const Canvas = ChartCanvasBlock as unknown as ComponentType<ChartBlockProps<T>>
  return (
    <div className={cn(!bare && [WORKSPACE_PANEL_CLASS_BLOCK, 'p-4'], fill && 'flex h-full flex-col', className)}>
      {props.data.length === 0 ? (
        <div {...box} className={cn('flex items-center justify-center text-body text-muted-foreground', box.className)}>Nothing to chart yet</div>
      ) : (
        <Suspense fallback={<div {...box} className={cn('animate-pulse rounded-control bg-muted/60', box.className)} />}>
          <Canvas {...props} />
        </Suspense>
      )}
    </div>
  )
}

/** Slanted lines in a colour, as a CSS background: something expected, beside the solid of what is in already. */
export function chartHatchBlock(color: string): string {
  const soft = (share: number) => `color-mix(in srgb, ${color} ${share}%, transparent)`
  return `repeating-linear-gradient(-45deg, ${soft(55)} 0 1.5px, ${soft(13)} 1.5px 5px)`
}

export interface ChartLegendItemBlock {
  label: ReactNode
  color: ChartColorBlock
  /** What the chart draws for it, so the key and the picture match. */
  mark?: 'dot' | 'square' | 'diamond' | 'line' | 'dashed' | 'dotted' | 'hatched'
  /** A line with a small hollow circle at each point. */
  dots?: boolean
}

/**
 * The key to a chart, when it sits in a heading of your own (with a `bare`
 * ChartBlock) or names marks the chart's own legend cannot. Items wrap between
 * each other, never inside.
 */
export function ChartLegendBlock({ items, className }: { items: ChartLegendItemBlock[]; className?: string }) {
  return (
    <div className={cn('flex flex-wrap items-center gap-x-4 gap-y-1 text-label text-muted-foreground', className)}>
      {items.map((item, index) => {
        const mark = item.mark ?? 'dot'
        const color = typeof item.color === 'string' ? item.color : 'var(--mark)'
        const isLine = mark === 'line' || mark === 'dashed' || mark === 'dotted'
        return (
          <span
            key={index}
            className={cn('inline-flex items-center gap-1.5 whitespace-nowrap', typeof item.color !== 'string' && '[--mark:var(--mark-light)] dark:[--mark:var(--mark-dark)]')}
            style={typeof item.color === 'string' ? undefined : { '--mark-light': item.color.light, '--mark-dark': item.color.dark } as CSSProperties}
          >
            {isLine ? (
              <span className="relative inline-flex w-4 items-center justify-center">
                <span
                  className={cn('inline-block w-4', mark === 'line' ? 'border-t-2 border-solid' : mark === 'dashed' ? 'border-t-[1.5px] border-dashed' : 'border-t-[1.5px] border-dotted')}
                  style={{ borderColor: color }}
                />
                {item.dots && <span className="absolute h-[7px] w-[7px] rounded-full border-[1.5px] bg-card" style={{ borderColor: color }} />}
              </span>
            ) : (
              <span
                className={cn('inline-block', mark === 'dot' && 'h-2 w-2 rounded-full', (mark === 'square' || mark === 'hatched') && 'h-2 w-2 rounded-[2px]', mark === 'diamond' && 'h-1.5 w-1.5 rotate-45')}
                style={{ background: mark === 'hatched' ? chartHatchBlock(color) : color }}
              />
            )}
            {item.label}
          </span>
        )
      })}
    </div>
  )
}

export interface DonutSliceBlock {
  key: string
  label: string
  value: number
  color: string
  /** A lighter part of the same thing: its options beside its shares. */
  opacity?: number
}

export interface DonutChartBlockProps<S extends DonutSliceBlock = DonutSliceBlock> {
  slices: S[]
  /** The ring's inner and outer radius, in pixels. */
  inner?: number
  outer?: number
  /** Words beside a slice, in its colour with a quieter second line. `null` for a slice too thin to name.
   *  Words that would print over a larger slice's are left out, so the list beside it has every figure. */
  labelOf?: (slice: S) => { primary: string; secondary?: string } | null
  formatValue?: (value: number) => string
  /** The tooltip's words for a slice. Left out: its label, amount and share. */
  tooltip?: (slice: S) => ReactNode
  onPick?: (slice: S) => void
  /** What the hole says: the one figure the ring is about. */
  children?: ReactNode
  /** Sets the box it is drawn in: `h-[260px] w-[320px]`. */
  className?: string
}

/**
 * Shares of one whole as a ring, with the point of it written in the hole.
 * For up to about eight parts, or many with only the large ones named, beside
 * a list that gives every figure. Not for change over time, or for parts of
 * nearly equal size: those are bars (ChartBlock).
 */
export function DonutChartBlock<S extends DonutSliceBlock = DonutSliceBlock>({ className, children, ...props }: DonutChartBlockProps<S>) {
  const Canvas = DonutCanvasBlock as unknown as ComponentType<Omit<DonutChartBlockProps<S>, 'className' | 'children'>>
  // Never so low that the words at the top and the bottom are cut off.
  const minHeight = props.labelOf && 2 * ((props.outer ?? 100) + 28)
  return (
    <div className={cn('relative', className ?? 'h-[240px] w-[300px]')} style={{ minHeight }}>
      <Suspense fallback={<div className="h-full w-full animate-pulse rounded-full bg-muted/60" />}>
        <Canvas {...props} />
      </Suspense>
      {children && <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>}
    </div>
  )
}

/**
 * A tiny line with no axes, for a trend next to a number (inside a StatBlock
 * or a table cell). It says "going up" or "going down", not how much; with
 * `onPoint`, the number beside it can say the figure under the pointer.
 */
export function SparklineBlock({
  values,
  width = 88,
  height = 24,
  zero = false,
  onPoint,
  className,
}: {
  /** Oldest first. Gaps (`null`) are skipped. */
  values: Array<number | null>
  /** A gain or a loss: zero is always on it, as a faint line. */
  zero?: boolean
  width?: number
  height?: number
  /** Which of `values` the pointer is nearest to (never a gap), marked on the line; null when it leaves. */
  onPoint?: (index: number | null) => void
  className?: string
}) {
  const [pointed, setPointed] = useState<number | null>(null)
  const points = values.map((value, index) => ({ value, index })).filter((point): point is { value: number; index: number } => typeof point.value === 'number')
  if (points.length < 2) return <span className={className} style={{ display: 'inline-block', width, height }} />
  const low = Math.min(...points.map(point => point.value), zero ? 0 : Infinity)
  const high = Math.max(...points.map(point => point.value), zero ? 0 : -Infinity)
  const span = high - low || 1
  const last = values.length - 1 || 1
  const x = (index: number) => 2 + (index / last) * (width - 4)
  const y = (value: number) => height - 3 - ((value - low) / span) * (height - 6)
  const path = points.map((point, order) => `${order === 0 ? 'M' : 'L'}${x(point.index).toFixed(1)},${y(point.value).toFixed(1)}`).join(' ')
  const end = points.find(point => point.index === pointed) ?? points[points.length - 1]
  const point = (index: number | null) => {
    if (index === pointed) return
    setPointed(index)
    onPoint?.(index)
  }
  const follow = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    const at = (event.clientX - box.left) * (width / (box.width || width))
    point(points.reduce((best, next) => (Math.abs(x(next.index) - at) < Math.abs(x(best.index) - at) ? next : best)).index)
  }
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true" className={cn('text-foreground/70', className)}
      {...(onPoint && { onPointerDown: follow, onPointerMove: follow, onPointerLeave: () => point(null) })}>
      {zero && <path d={`M0 ${y(0)}H${width}`} stroke="currentColor" strokeOpacity={0.25} strokeDasharray="2 2" />}
      <path d={path} fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={x(end.index)} cy={y(end.value)} r={2} fill="currentColor" />
    </svg>
  )
}
