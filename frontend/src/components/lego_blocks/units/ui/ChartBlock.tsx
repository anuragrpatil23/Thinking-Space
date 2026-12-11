import { lazy, Suspense } from 'react'
import { WORKSPACE_PANEL_CLASS_BLOCK } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import { cn } from '@/lib/utils'

const ChartCanvasBlock = lazy(() => import('@/components/lego_blocks/units/ui/ChartCanvasBlock'))

export interface ChartSeriesBlock {
  /** The property of each data row this series reads. */
  key: string
  /** Its name in the legend and the tooltip. */
  label: string
}

export interface ChartBlockProps {
  /**
   * `line`: how something changes over time. `bar`: amounts compared across a
   * few named things, or per day/week/month. `area`: one total over time where
   * the size of the amount matters.
   */
  kind: 'line' | 'bar' | 'area'
  /** One object per point along the bottom: `{ day: '2026-12-01', kg: 70.5 }`. */
  data: Array<Record<string, string | number | null>>
  /** The property that runs along the bottom. */
  xKey: string
  /**
   * What is drawn, at most six. Their order is their colour, so keep it the
   * same everywhere a series appears. All series share ONE scale: two things
   * measured in different units need two charts, never two axes.
   */
  series: ChartSeriesBlock[]
  height?: number
  /** How an amount is written on the axis and in the tooltip. */
  formatValue?: (value: number) => string
  /** How a bottom label is written (a day as "Dec 10"). */
  formatX?: (value: string | number) => string
  /**
   * A shaded strip across the chart between two amounts on the scale, with
   * its words in the corner: a range to stay out of ("under 80%"). One only.
   */
  band?: { from: number; to: number; label: string }
  /** A fixed scale (a percentage from 0 to 100) instead of one fitted to the data. */
  yDomain?: [number, number]
  /**
   * Leave a missing point (`null`) as a break in the line instead of joining
   * across it: for times when there was nothing to measure.
   */
  gaps?: boolean
  className?: string
}

/**
 * A line, bar or area chart with the app's look built in: quiet grid, one
 * axis, a legend when there is more than one series, and a tooltip on hover.
 * The same numbers should also be reachable as a table (a DataTableBlock in
 * another view or below), for anyone who cannot read them off a picture.
 *
 * For one number, use a StatBlock; for a small trend beside a number, a
 * SparklineBlock. Neither needs this.
 */
export function ChartBlock({ className, ...props }: ChartBlockProps) {
  const height = props.height ?? 220
  return (
    <div className={cn(WORKSPACE_PANEL_CLASS_BLOCK, 'p-4', className)}>
      {props.data.length === 0 ? (
        <div className="flex items-center justify-center text-[13px] text-muted-foreground" style={{ height }}>Nothing to chart yet</div>
      ) : (
        <Suspense fallback={<div className="animate-pulse rounded-lg bg-muted/60" style={{ height }} />}>
          <ChartCanvasBlock {...props} />
        </Suspense>
      )}
    </div>
  )
}

/**
 * A tiny line with no axes, for a trend next to a number (inside a StatBlock
 * or a table cell). It says "going up" or "going down", not how much.
 */
export function SparklineBlock({
  values,
  width = 88,
  height = 24,
  className,
}: {
  /** Oldest first. Gaps (`null`) are skipped. */
  values: Array<number | null>
  width?: number
  height?: number
  className?: string
}) {
  const points = values.map((value, index) => ({ value, index })).filter((point): point is { value: number; index: number } => typeof point.value === 'number')
  if (points.length < 2) return <span className={className} style={{ display: 'inline-block', width, height }} />
  const low = Math.min(...points.map(point => point.value))
  const high = Math.max(...points.map(point => point.value))
  const span = high - low || 1
  const last = values.length - 1 || 1
  const x = (index: number) => 2 + (index / last) * (width - 4)
  const y = (value: number) => height - 3 - ((value - low) / span) * (height - 6)
  const path = points.map((point, order) => `${order === 0 ? 'M' : 'L'}${x(point.index).toFixed(1)},${y(point.value).toFixed(1)}`).join(' ')
  const end = points[points.length - 1]
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true" className={cn('text-foreground/70', className)}>
      <path d={path} fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={x(end.index)} cy={y(end.value)} r={2} fill="currentColor" />
    </svg>
  )
}
