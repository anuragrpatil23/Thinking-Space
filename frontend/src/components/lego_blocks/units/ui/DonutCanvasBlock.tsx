import { appLocaleBlock } from '@/services/lego_blocks/units/regionFormatBlock'
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import type { DonutChartBlockProps, DonutSliceBlock } from '@/components/lego_blocks/units/ui/ChartBlock'

// The drawing half of DonutChartBlock, apart for the same reason as
// ChartCanvasBlock: the charting library loads when a chart is first shown.
// Import DonutChartBlock, never this.

/** Where a slice's words go: just past the ring at its middle, reading away from it. */
export function donutLabelPlaceBlock(cx: number, cy: number, midAngle: number, outer: number): { x: number; y: number; anchor: 'start' | 'end' } {
  const radians = (-midAngle * Math.PI) / 180
  return {
    x: cx + (outer + 14) * Math.cos(radians),
    y: cy + (outer + 14) * Math.sin(radians),
    anchor: Math.cos(radians) >= 0 ? 'start' : 'end',
  }
}

export default function DonutCanvasBlock({
  slices,
  inner = 66,
  outer = 100,
  labelOf,
  formatValue = value => value.toLocaleString(appLocaleBlock()),
  tooltip,
  onPick,
}: Omit<DonutChartBlockProps, 'className' | 'children'>) {
  const total = slices.reduce((sum, slice) => sum + slice.value, 0)
  const sliceOf = (key: unknown) => slices.find(slice => slice.key === key)
  const drawLabel = (props: { cx?: number; cy?: number; midAngle?: number; outerRadius?: number; payload?: DonutSliceBlock }) => {
    const { cx, cy, midAngle, outerRadius, payload } = props
    const slice = sliceOf(payload?.key)
    const words = slice && labelOf?.(slice)
    if (!slice || !words || cx === undefined || cy === undefined || midAngle === undefined || outerRadius === undefined) return null
    const { x, y, anchor } = donutLabelPlaceBlock(cx, cy, midAngle, outerRadius)
    return (
      <g>
        <text x={x} y={words.secondary ? y - 6 : y} textAnchor={anchor} dominantBaseline="central" fontSize={11} fontWeight={600} fill={slice.color}>{words.primary}</text>
        {words.secondary && <text x={x} y={y + 7} textAnchor={anchor} dominantBaseline="central" fontSize={10} fill="hsl(var(--muted-foreground))">{words.secondary}</text>}
      </g>
    )
  }
  return (
    <ResponsiveContainer width="100%" height="100%">
      {/* One picture with everything in its name. No stop for Tab: the arrow keys do nothing in a ring. */}
      <PieChart accessibilityLayer={false} role="img" aria-label={`Ring chart: ${slices.map(slice => `${slice.label} ${formatValue(slice.value)}`).join(', ')}`}>
        <Pie
          data={slices.map(({ key, label, value }) => ({ key, label, value }))}
          dataKey="value"
          rootTabIndex={-1}
          nameKey="label"
          innerRadius={inner}
          outerRadius={outer}
          label={labelOf ? drawLabel : false}
          labelLine={false}
          // The panel's own colour between slices, in either mode.
          stroke="hsl(var(--card))"
          strokeWidth={1}
          isAnimationActive={false}
          onClick={onPick && ((_, index) => { if (slices[index]) onPick(slices[index]) })}
        >
          {slices.map(slice => <Cell key={slice.key} fill={slice.color} fillOpacity={slice.opacity ?? 1} className={onPick ? 'outline-none' : 'outline-none'} />)}
        </Pie>
        <Tooltip
          cursor={false}
          isAnimationActive={false}
          content={({ active, payload }) => {
            const slice = active ? sliceOf((payload?.[0]?.payload as DonutSliceBlock | undefined)?.key) : undefined
            if (!slice) return null
            return (
              <div className="rounded-control border border-border/70 bg-card px-2.5 py-2 text-label text-foreground shadow-lg">
                {tooltip ? tooltip(slice) : (
                  <span className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full" style={{ background: slice.color }} />
                    <span className="text-muted-foreground">{slice.label}</span>
                    <span className="pl-2 tabular-nums">{formatValue(slice.value)}{total > 0 && ` (${((slice.value / total) * 100).toFixed(1)}%)`}</span>
                  </span>
                )}
              </div>
            )
          }}
        />
      </PieChart>
    </ResponsiveContainer>
  )
}
