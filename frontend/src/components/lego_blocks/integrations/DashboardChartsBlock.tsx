import { appLocaleBlock } from '@/services/lego_blocks/units/regionFormatBlock'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Files, Lightbulb, Brain } from 'lucide-react'
import { WorkspaceSegmentedBlock, panelClassBlock } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import type { DashboardDay, DashboardSeries } from '@/services/lego_blocks/integrations/dashboardActivityBlock'
import {
  DASHBOARD_RANGE_PRESETS,
  type DashboardRangePreset,
} from '@/components/lego_blocks/hooks/shared/useDashboardActivityBlock'
import { cn } from '@/lib/utils'
import { CHART_COUNTS_BLOCK, chartPartsBlock, rgbBlock, rgbaBlock, type RgbBlock } from '@/services/lego_blocks/units/chartPaletteBlock'
import { useDarkModeClassBlock } from '@/components/lego_blocks/hooks/shared/useDarkModeClassBlock'
import { HeadingBlock } from '@/components/lego_blocks/units/ui/HeadingBlock'
import { BannerBlock } from '@/components/lego_blocks/units/ui/StateBlock'

type AccentKey = 'sky' | 'amber' | 'violet'

interface ChartCardSpec {
  key: 'files_modified' | 'insights_logged' | 'memorized_sessions'
  label: string
  description: string
  accent: AccentKey
  icon: typeof Files
}

const CARDS: ChartCardSpec[] = [
  {
    key: 'files_modified',
    label: 'Files changed',
    description: 'Notes modified per day',
    accent: 'sky',
    icon: Files,
  },
  {
    key: 'insights_logged',
    label: 'Insights',
    description: 'Daily insight notes captured',
    accent: 'amber',
    icon: Lightbulb,
  },
  {
    key: 'memorized_sessions',
    label: 'Memorized',
    description: 'Memorization sessions logged',
    accent: 'violet',
    icon: Brain,
  },
]

const ACCENTS: Record<AccentKey, { colour: RgbBlock; chip: string; chipActive: string }> = {
  sky: {
    colour: CHART_COUNTS_BLOCK.sky,
    chip: 'text-info-vivid',
    chipActive: 'bg-info-vivid/15 text-info-vivid ring-info-vivid/30',
  },
  amber: {
    colour: CHART_COUNTS_BLOCK.amber,
    chip: 'text-warning-vivid',
    chipActive: 'bg-warning-vivid/15 text-warning-vivid ring-warning-vivid/30',
  },
  violet: {
    colour: CHART_COUNTS_BLOCK.violet,
    chip: 'text-tone-violet-vivid',
    chipActive: 'bg-tone-violet-vivid/15 text-tone-violet-vivid ring-tone-violet-vivid/30',
  },
}

function formatTickDate(iso: string): string {
  const d = new Date(iso + 'T00:00:00')
  return d.toLocaleDateString(appLocaleBlock(), { month: 'short', day: 'numeric' })
}

function formatTooltipDate(iso: string): string {
  const d = new Date(iso + 'T00:00:00')
  return d.toLocaleDateString(appLocaleBlock(), { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
}

interface DashboardChartsBlockProps {
  series: DashboardSeries | null
  loading: boolean
  error: string | null
  preset: DashboardRangePreset
  onPresetChange: (preset: DashboardRangePreset) => void
  /** Show the Insights + Memorized cards. Off by default — those depend on a
   *  vault-specific note structure most users don't have. */
  showDailyHighlights?: boolean
}

export default function DashboardChartsBlock({
  series,
  loading,
  error,
  preset,
  onPresetChange,
  showDailyHighlights = false,
}: DashboardChartsBlockProps) {
  const days = series?.days ?? []
  const visibleCards = showDailyHighlights
    ? CARDS
    : CARDS.filter(c => c.key === 'files_modified')
  const gridCols = visibleCards.length >= 3
    ? 'md:grid-cols-3'
    : visibleCards.length === 2 ? 'md:grid-cols-2' : 'md:grid-cols-1'

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <HeadingBlock level="section" className="mb-0">Activity</HeadingBlock>
          <p className="text-label leading-4 text-muted-foreground">
            Files changed, insights captured, and memorization sessions over time.
          </p>
        </div>
        <RangePills preset={preset} onChange={onPresetChange} />
      </div>

      {error ? (
        <BannerBlock tone="bad" title="The activity could not be read">{error}</BannerBlock>
      ) : (
        <div className={cn('grid grid-cols-1 gap-3', gridCols)}>
          {visibleCards.map((card) => (
            <ChartCard
              key={card.key}
              spec={card}
              days={days}
              total={series?.totals[card.key] ?? 0}
              loading={loading}
            />
          ))}
        </div>
      )}
    </div>
  )
}

function RangePills({
  preset,
  onChange,
}: {
  preset: DashboardRangePreset
  onChange: (p: DashboardRangePreset) => void
}) {
  return (
    <WorkspaceSegmentedBlock
      ariaLabel="Range"
      options={DASHBOARD_RANGE_PRESETS.map(option => ({ value: option.id, label: option.label }))}
      value={preset}
      onChange={onChange}
    />
  )
}

interface ChartCardProps {
  spec: ChartCardSpec
  days: DashboardDay[]
  total: number
  loading: boolean
}

function ChartCard({ spec, days, total, loading }: ChartCardProps) {
  const accent = ACCENTS[spec.accent]
  const { hostRef, isDark } = useDarkModeClassBlock()
  const chart = chartPartsBlock(isDark)
  const Icon = spec.icon
  const chartHostRef = useRef<HTMLDivElement | null>(null)
  const [chartHostReady, setChartHostReady] = useState(false)
  const gradId = useMemo(() => `dash-grad-${spec.key}-${Math.random().toString(36).slice(2, 8)}`, [spec.key])

  const data = days.map((d) => ({
    date: d.date,
    value: d[spec.key],
  }))

  const maxValue = data.reduce((m, d) => (d.value > m ? d.value : m), 0)
  const yMax = Math.max(1, Math.ceil(maxValue * 1.15))

  useEffect(() => {
    const node = chartHostRef.current
    if (!node) return

    const updateChartHostReady = () => {
      setChartHostReady(node.clientWidth > 0 && node.clientHeight > 0)
    }

    updateChartHostReady()
    const observer = new ResizeObserver(() => updateChartHostReady())
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  return (
    <div ref={hostRef} className={cn(panelClassBlock(), 'group relative overflow-hidden p-4')}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <span className={cn('rounded-control p-1.5 ring-1', accent.chipActive)}>
              <Icon className="h-3.5 w-3.5" />
            </span>
            <span className="text-label leading-4 font-medium text-muted-foreground">
              {spec.label}
            </span>
          </div>
          <p className="mt-1 text-caption text-muted-foreground/80">{spec.description}</p>
        </div>
        <div className="text-right">
          <div className="text-2xl font-semibold tabular-nums text-foreground">
            {loading ? <span className="inline-block h-7 w-10 rounded-control bg-foreground/[0.07]" /> : total.toLocaleString()}
          </div>
          <div className="text-caption text-muted-foreground">total</div>
        </div>
      </div>

      <div ref={chartHostRef} className="mt-3 h-32 min-w-0">
        {loading ? (
          <div role="status" aria-label="Reading the activity" className="ltm-waiting-soon h-full w-full rounded-control bg-foreground/[0.05]" />
        ) : chartHostReady ? (
          <ResponsiveContainer
            width="100%"
            height="100%"
            minWidth={1}
            minHeight={1}
            initialDimension={{ width: 1, height: 1 }}
          >
            <AreaChart data={data} aria-label={`${spec.label} by day. The arrow keys move along it.`} margin={{ top: 4, right: 4, bottom: 0, left: -22 }}>
              <defs>
                <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={rgbaBlock(accent.colour, 0.55)} />
                  <stop offset="100%" stopColor={rgbaBlock(accent.colour, 0)} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke={chart.grid} vertical={false} />
              <XAxis
                dataKey="date"
                tick={{ fontSize: 10, fill: chart.axis }}
                tickLine={false}
                axisLine={false}
                interval="preserveStartEnd"
                tickFormatter={formatTickDate}
                minTickGap={24}
              />
              <YAxis
                domain={[0, yMax]}
                tick={{ fontSize: 10, fill: chart.axis }}
                tickLine={false}
                axisLine={false}
                width={28}
                allowDecimals={false}
              />
              <Tooltip
                cursor={{ stroke: rgbBlock(accent.colour), strokeOpacity: 0.25, strokeWidth: 1 }}
                content={({ active, payload }) => {
                  if (!active || !payload || payload.length === 0) return null
                  const point = payload[0].payload as { date: string; value: number }
                  return (
                    <div className="ltm-popover rounded-control px-3 py-2 text-label">
                      <div className="text-foreground/70">{formatTooltipDate(point.date)}</div>
                      <div className="mt-0.5 flex items-baseline gap-1.5">
                        <span className="text-lead leading-6 font-semibold tabular-nums" style={{ color: rgbBlock(accent.colour) }}>
                          {point.value}
                        </span>
                        <span className="text-caption text-muted-foreground">
                          {spec.label}
                        </span>
                      </div>
                    </div>
                  )
                }}
              />
              <Area
                type="monotone"
                dataKey="value"
                stroke={rgbBlock(accent.colour)}
                strokeWidth={2}
                fill={`url(#${gradId})`}
                isAnimationActive
                animationDuration={650}
                animationEasing="ease-out"
                dot={false}
                activeDot={{ r: 4, strokeWidth: 0, fill: rgbBlock(accent.colour) }}
              />
            </AreaChart>
          </ResponsiveContainer>
        ) : null}
      </div>
    </div>
  )
}
