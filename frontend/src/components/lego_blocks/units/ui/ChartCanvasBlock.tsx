import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useDarkModeClassBlock } from '@/components/lego_blocks/hooks/shared/useDarkModeClassBlock'
import type { ChartBlockProps } from '@/components/lego_blocks/units/ui/ChartBlock'

// The drawing half of ChartBlock, in its own file so the charting library is
// only fetched when a chart is first shown (docs/contracts/STARTUP-PERFORMANCE.md).
// Import ChartBlock, never this.

// Six hues in a fixed order, each stepped once for the light card and once for
// the dark one. Checked with the dataviz validator against both surfaces
// (#ffffff, #1f1f1f): colour-blind separation between neighbours, and a floor
// for full-colour readers. A series keeps its slot whatever else is shown.
// Four of the light steps sit under 3:1 against white, so a chart always
// carries its legend and tooltip: colour is never the only way to tell.
export const CHART_SERIES_COLORS_BLOCK = {
  light: ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17'],
  dark: ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23'],
} as const

export const CHART_MAX_SERIES_BLOCK = CHART_SERIES_COLORS_BLOCK.light.length

export default function ChartCanvasBlock({
  kind,
  data,
  xKey,
  series,
  height = 220,
  formatValue = value => value.toLocaleString(),
  formatX = value => String(value),
  band,
  yDomain,
  gaps = false,
}: ChartBlockProps) {
  const { hostRef, isDark } = useDarkModeClassBlock<HTMLDivElement>()
  const palette = isDark ? CHART_SERIES_COLORS_BLOCK.dark : CHART_SERIES_COLORS_BLOCK.light
  const shown = series.slice(0, CHART_MAX_SERIES_BLOCK)
  const ink = isDark ? '#9c9c9c' : '#666666'
  const grid = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.07)'

  const axes = (
    <>
      <CartesianGrid vertical={false} stroke={grid} />
      <XAxis
        dataKey={xKey}
        tickFormatter={formatX}
        tick={{ fontSize: 11, fill: ink }}
        tickLine={false}
        axisLine={{ stroke: grid }}
        minTickGap={24}
      />
      <YAxis
        tickFormatter={(value: number) => formatValue(value)}
        tick={{ fontSize: 11, fill: ink }}
        tickLine={false}
        axisLine={false}
        width={44}
        // A bar or an area shows an amount by its size, so it must stand on zero. A line shows
        // change by its position, so it is fitted to the data: from zero, a weight moving
        // between 70 and 74 is a flat line that says nothing.
        domain={yDomain ?? (kind === 'line' ? [(low: number) => Math.floor(low - Math.max(Math.abs(low) * 0.01, 0.5)), (high: number) => Math.ceil(high + Math.max(Math.abs(high) * 0.01, 0.5))] : [0, 'auto'])}
        allowDecimals
      />
      {band && (
        <ReferenceArea
          y1={band.from}
          y2={band.to}
          fill={isDark ? 'rgba(242,166,0,0.10)' : 'rgba(242,166,0,0.12)'}
          stroke="none"
          ifOverflow="extendDomain"
          label={{ value: band.label, position: 'insideBottomLeft', fontSize: 11, fill: ink }}
        />
      )}
      <Tooltip
        cursor={kind === 'bar' ? { fill: grid } : { stroke: ink, strokeWidth: 1, strokeDasharray: '3 3' }}
        isAnimationActive={false}
        content={({ active, payload, label }) => {
          if (!active || !payload?.length) return null
          return (
            <div className="rounded-lg border border-border/70 bg-card px-2.5 py-2 text-[12px] shadow-lg">
              <div className="mb-1 font-medium text-foreground">{formatX(label as string | number)}</div>
              {payload.map((entry) => {
                const index = shown.findIndex(item => item.key === entry.dataKey)
                return (
                  <div key={String(entry.dataKey)} className="flex items-center gap-2 text-muted-foreground">
                    <span className="h-2 w-2 rounded-full" style={{ background: palette[index] ?? ink }} />
                    <span>{shown[index]?.label ?? String(entry.dataKey)}</span>
                    <span className="ml-auto pl-3 tabular-nums text-foreground">
                      {typeof entry.value === 'number' ? formatValue(entry.value) : '—'}
                    </span>
                  </div>
                )
              })}
            </div>
          )
        }}
      />
    </>
  )
  const margin = { top: 8, right: 8, bottom: 0, left: 0 }

  return (
    <div ref={hostRef}>
      {shown.length > 1 && (
        <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-muted-foreground">
          {shown.map((item, index) => (
            <span key={item.key} className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full" style={{ background: palette[index] }} />
              {item.label}
            </span>
          ))}
        </div>
      )}
      <div style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          {kind === 'bar' ? (
            <BarChart data={data} margin={margin} barCategoryGap="28%" barGap={2}>
              {axes}
              {shown.map((item, index) => (
                <Bar key={item.key} dataKey={item.key} fill={palette[index]} radius={[4, 4, 0, 0]} maxBarSize={36} isAnimationActive={false} />
              ))}
            </BarChart>
          ) : kind === 'area' ? (
            <AreaChart data={data} margin={margin}>
              {axes}
              {shown.map((item, index) => (
                <Area key={item.key} type="monotone" dataKey={item.key} stroke={palette[index]} strokeWidth={2} fill={palette[index]} fillOpacity={0.12} connectNulls={!gaps} isAnimationActive={false} dot={false} activeDot={{ r: 4, strokeWidth: 2, stroke: isDark ? '#1f1f1f' : '#ffffff' }} />
              ))}
            </AreaChart>
          ) : (
            <LineChart data={data} margin={margin}>
              {axes}
              {shown.map((item, index) => (
                <Line key={item.key} type="monotone" dataKey={item.key} stroke={palette[index]} strokeWidth={2} connectNulls={!gaps} isAnimationActive={false} dot={data.length <= 31 ? { r: 2.5, strokeWidth: 0, fill: palette[index] } : false} activeDot={{ r: 4, strokeWidth: 2, stroke: isDark ? '#1f1f1f' : '#ffffff' }} />
              ))}
            </LineChart>
          )}
        </ResponsiveContainer>
      </div>
    </div>
  )
}
