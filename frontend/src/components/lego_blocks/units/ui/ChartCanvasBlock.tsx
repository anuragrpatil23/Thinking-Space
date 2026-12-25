import { useTextGrowthBlock } from '@/components/lego_blocks/hooks/shared/useTextGrowthBlock'
import { chartFineDecimalsBlock, chartLineEndsBlock } from '@/services/lego_blocks/units/chartScaleBlock'
import { appLocaleBlock } from '@/services/lego_blocks/units/regionFormatBlock'
import { chartColorBlock } from '@/services/lego_blocks/units/chartPaletteBlock'
import { useId, useRef, useState, type ReactNode } from 'react'
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  LabelList,
  Line,
  ReferenceArea,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  Tooltip,
  XAxis,
  YAxis,
  type LabelProps,
} from 'recharts'
import { useDarkModeClassBlock } from '@/components/lego_blocks/hooks/shared/useDarkModeClassBlock'
import { ChartLegendBlock, type ChartBlockProps, type ChartColorBlock, type ChartMarkBlock, type ChartRowBlock, type ChartSeriesBlock } from '@/components/lego_blocks/units/ui/ChartBlock'
import { CHART_NARROW_BLOCK, CHART_STRIP_HEIGHT_BLOCK, chartEdgeWidthBlock, ChartEdgeWordsBlock, ChartHeldCardBlock, ChartStripMarksBlock, type ChartHeldBlock } from '@/components/lego_blocks/units/ui/ChartEdgeWordsBlock'
import { ChartCalloutsBlock, ChartSpansBlock } from '@/components/lego_blocks/units/ui/ChartCalloutsBlock'
import { cn } from '@/lib/utils'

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

const INK = 'hsl(var(--muted-foreground))'
const CARD = 'hsl(var(--card))'
const DASH = { dashed: '4 3', dotted: '2 3' } as const
const CURVE = { smooth: 'monotone', straight: 'linear', step: 'stepAfter' } as const
const LABEL_AT = { 'top-left': 'insideTopLeft', 'top-right': 'insideTopRight', 'bottom-left': 'insideBottomLeft', 'bottom-right': 'insideBottomRight' } as const
/** An upright line with no corner asked for has its words above the plot: beside the line they lie behind a bar. */
const overPlot = (mark: ChartMarkBlock) => mark.kind === 'line' && mark.x !== undefined && !mark.labelAt
const ROUND: Record<NonNullable<ChartSeriesBlock['round']>, [number, number, number, number]> = {
  top: [4, 4, 0, 0],
  bottom: [0, 0, 3, 3],
  all: [3, 3, 3, 3],
  none: [0, 0, 0, 0],
}

/** The series that are drawn: every one with a colour of its own, and as many of the rest as there are kit colours. */
export function chartShownSeriesBlock<S extends { color?: ChartColorBlock }>(series: S[], isDark: boolean): Array<{ item: S; color: string }> {
  const palette = isDark ? CHART_SERIES_COLORS_BLOCK.dark : CHART_SERIES_COLORS_BLOCK.light
  return series.flatMap((item, index) => {
    const color = item.color ? chartColorBlock(item.color, isDark) : palette[index]
    return color ? [{ item, color }] : []
  })
}

/**
 * Where a bar's amount is written: above a gain's top, below a loss's bottom.
 * The charting library gives a bar below zero a negative height measured from
 * its far end in one place and a positive one in another; both read right here.
 */
export function chartBarLabelYBlock(value: number, y: number, height: number): number {
  return value < 0 ? Math.max(y, y + height) + 12 : Math.min(y, y + height) - 5
}

const KIND = { bar: 'Bar chart', line: 'Line chart', area: 'Area chart' } as const

/** What a screen reader says of a chart: its kind, what it draws, from where to where, and what the keys do. */
export function chartNameBlock(kind: keyof typeof KIND, labels: string[], from: string, to: string, opens = false): string {
  return `${KIND[kind]}: ${labels.join(', ')}. ${from === to ? from : `${from} to ${to}`}. The arrow keys move along it${opens ? ', Enter opens' : ''}.`
}

// The charting library finds the parts of a chart by their type, so what draws one is a
// plain function that gives the part itself, never a component around it.

/** What every part of one chart is drawn with. */
interface ChartLook {
  isDark: boolean
  faint: string
  tick: { fontSize: number; fill: string }
  /** How far the words have grown with the system's text size: the room beside the plot grows with them. */
  grown: number
}

function drawMark(mark: ChartMarkBlock, index: number, { isDark, tick }: ChartLook): ReactNode {
  const key = mark.key ?? `mark-${index}`
  const color = mark.color ? chartColorBlock(mark.color, isDark) : INK
  const strokeDasharray = mark.dash ? DASH[mark.dash] : undefined
  const label = mark.label ? { value: mark.label, position: overPlot(mark) ? 'top' as const : LABEL_AT[mark.labelAt ?? 'top-left'], fontSize: tick.fontSize, fill: color } : undefined
  if (mark.kind === 'line') return <ReferenceLine key={key} x={mark.x} y={mark.y} stroke={color} strokeOpacity={mark.opacity} strokeDasharray={strokeDasharray} label={label} />
  // On the card's own ground: a line of the grid stops at the number and does not cross it.
  if (mark.kind === 'dot') return <ReferenceDot key={key} x={mark.x} y={mark.y} r={mark.size ?? 5} fill={mark.hollow ? CARD : color} stroke={mark.hollow ? color : CARD} strokeWidth={mark.size === 0 ? 0 : 1.5} label={mark.label ? { value: mark.label, position: 'top' as const, fontSize: tick.fontSize, fontWeight: 600, fill: 'hsl(var(--foreground))', stroke: CARD, strokeWidth: 5, strokeLinejoin: 'round' as const, paintOrder: 'stroke' } : undefined} />
  return (
    <ReferenceArea
      key={key}
      x1={mark.x?.[0]}
      x2={mark.x?.[1]}
      y1={mark.y?.[0]}
      y2={mark.y?.[1]}
      fill={color}
      fillOpacity={mark.opacity ?? 0.1}
      stroke={mark.edge ? color : 'none'}
      strokeOpacity={mark.edgeOpacity ?? 0.25}
      strokeDasharray={strokeDasharray}
      ifOverflow={mark.overflow === 'hide' ? 'hidden' : 'extendDomain'}
      label={label}
    />
  )
}

type ShownSeries = { item: ChartSeriesBlock; color: string }
type SeriesChart = Pick<ChartBlockProps, 'kind' | 'data'> & { isDark: boolean; gaps: boolean; maxBarWidth?: number; gradientId: string }

function drawBars({ item, color }: ShownSeries, { data, isDark, maxBarWidth }: SeriesChart): ReactNode {
  return (
      <Bar key={item.key} dataKey={item.key} stackId={item.stack} fill={color} stroke={item.solid ? CARD : undefined} strokeWidth={item.solid ? 2 : undefined} fillOpacity={item.opacity} radius={ROUND[item.round ?? 'top']} maxBarSize={maxBarWidth ?? 36} isAnimationActive={false}>
        {(item.colorOf || item.opacityOf) && data.map((row, index) => (
          <Cell key={index} fill={item.colorOf ? chartColorBlock(item.colorOf(row), isDark) : color} fillOpacity={item.opacityOf?.(row) ?? item.opacity} />
        ))}
        {item.valueLabel && (
          <LabelList
            dataKey={item.key}
            content={(props: LabelProps) => {
              const value = Number(props.value ?? 0)
              if (!value) return null
              return (
                <text x={Number(props.x ?? 0) + Number(props.width ?? 0) / 2} y={chartBarLabelYBlock(value, Number(props.y ?? 0), Number(props.height ?? 0))} textAnchor="middle" fontSize={10} fill={INK}>
                  {item.valueLabel!(value)}
                </text>
              )
            }}
          />
        )}
      </Bar>
    )
}

/** The rows whose amount has none beside it to draw a line to: `joins` says whether a line goes on over a gap. */
export function chartLoneRowsBlock(data: ReadonlyArray<ChartRowBlock>, key: string, joins: boolean): Set<number> {
  const at = data.flatMap((row, index) => (typeof row[key] === 'number' ? [index] : []))
  if (joins) return new Set(at.length === 1 ? at : [])
  return new Set(at.filter((index, place) => at[place - 1] !== index - 1 && at[place + 1] !== index + 1))
}

function drawSeries({ item, color }: ShownSeries, chart: SeriesChart): ReactNode {
  const { kind, data, gaps, gradientId } = chart
  const draw = item.draw ?? kind
  const join = !(item.gaps ?? gaps)
  const activeDot = { r: 4, strokeWidth: 2, stroke: CARD }
  if (draw === 'points') return <Scatter key={item.key} dataKey={item.key} fill={color} shape={item.mark ?? 'circle'} isAnimationActive={false} />
  if (draw === 'bar') return drawBars({ item, color }, chart)
  const line = {
    dataKey: item.key,
    type: CURVE[item.shape ?? 'smooth'],
    stroke: color,
    strokeWidth: item.width ?? 2,
    strokeOpacity: item.opacity,
    strokeDasharray: item.dash ? DASH[item.dash] : undefined,
    connectNulls: join,
    isAnimationActive: false,
  } as const
  const dots = item.dots ?? (data.length <= 31 ? 2.5 : false)
  const lone = dots === false || draw === 'area' ? chartLoneRowsBlock(data, item.key, join) : null
  // A line of one point has no length: it is a dot, or it is not seen at all.
  const loneDot = lone?.size ? ({ index, cx, cy }: { index?: number; cx?: number; cy?: number }) => (
    lone.has(index!) && typeof cx === 'number' && typeof cy === 'number' ? <circle key={`lone-${index}`} cx={cx} cy={cy} r={2.5} fill={color} /> : <g key={`lone-${index}`} />
  ) : false
  if (draw === 'area' && item.from) return <Area key={item.key} {...line} dataKey={(row: ChartRowBlock) => (typeof row[item.key] === 'number' && typeof row[item.from!] === 'number' ? [row[item.from!], row[item.key]] : null)} fill={color} fillOpacity={item.opacity ?? 0.13} stroke="none" dot={false} activeDot={false} />
  if (draw === 'area') return <Area key={item.key} {...line} fill={item.fade ? `url(#${gradientId}-${item.key})` : color} fillOpacity={item.solid ? item.opacity ?? 1 : item.fade ? 1 : 0.12} stroke={item.solid ? CARD : color} dot={loneDot} activeDot={activeDot} />
  const drawn = <Line key={item.key} {...line} dot={dots === false ? loneDot : item.dots === undefined ? { r: dots, strokeWidth: 0, fill: color } : { r: dots }} activeDot={activeDot} />
  return item.halo ? [<Line key={`${item.key}-halo`} {...line} stroke={CARD} strokeWidth={line.strokeWidth + 3} strokeDasharray={undefined} dot={false} activeDot={false} tooltipType="none" />, drawn] : drawn
}

/** Every point of the chart's lines: what a dot's words must not cover. */
const linePoints = (data: ChartRowBlock[], xKey: string, keys: string[]) => data.flatMap(row => keys.flatMap(key => (typeof row[key] === 'number' && row[xKey] !== null ? [{ x: row[xKey], y: row[key] }] : [])))

/** The colours that fade to nothing under an area. */
function drawFades(shown: ShownSeries[], gradientId: string): ReactNode {
  return (
    <defs>
      {shown.filter(({ item }) => item.fade).map(({ item, color }) => (
        <linearGradient key={item.key} id={`${gradientId}-${item.key}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={0.22} />
          <stop offset="100%" stopColor={color} stopOpacity={0} />
        </linearGradient>
      ))}
    </defs>
  )
}

function drawXAxis({ xKey, x = {}, formatX, bare }: Pick<ChartBlockProps, 'xKey' | 'x' | 'formatX' | 'bare'>, { tick, faint }: ChartLook): ReactNode {
  const scale = x.scale ?? 'names'
  return (
    <XAxis
      dataKey={xKey}
      tickFormatter={formatX}
      hide={x.hide}
      tick={x.tilt ? { ...tick, textAnchor: 'end' } : tick}
      tickLine={false}
      axisLine={bare ? false : { stroke: faint }}
      minTickGap={x.minGap ?? 24}
      interval={x.tilt ? 0 : x.skip === 'even' ? 'equidistantPreserveStart' : x.skip}
      {...(x.tilt ? { angle: -42, height: 84, tickMargin: 6 } : {})}
      ticks={x.ticks}
      {...(x.labelGap ? { tickMargin: x.labelGap, height: x.labelGap + 18 } : {})}
      {...(scale === 'names' ? {} : { type: 'number' as const, scale: scale === 'time' ? ('time' as const) : ('auto' as const), domain: x.domain ?? ['dataMin', 'dataMax'] })}
    />
  )
}

function drawYAxis({ y = {}, yDomain, formatValue }: Pick<ChartBlockProps, 'y' | 'yDomain'> & { formatValue: (value: number) => string }, anyBars: boolean, { tick, grown }: ChartLook): ReactNode {
  return (
    <YAxis
      tickFormatter={(value: number) => (y.format ?? formatValue)(value)}
      tick={tick}
      tickLine={false}
      axisLine={false}
      width={(y.width ?? 44) * grown}
      ticks={y.ticks}
      tickCount={y.tickCount}
      // A bar or an area shows an amount by its size, so it must stand on zero. A line shows
      // change by its position, so it is fitted to the data: from zero, a weight moving
      // between 70 and 74 is a flat line that says nothing.
      domain={y.domain ?? yDomain ?? (anyBars ? [0, 'auto'] : (ends: readonly [number, number]) => chartLineEndsBlock(ends, y.tickCount))}
      allowDecimals={!y.whole}
    />
  )
}

/** What the pointer or the keys stand on: the chart's own words for it, or every series with its amount. */
function ChartTooltipCard({ own, title, entries, shown, isDark, formatValue }: {
  own: ReactNode
  title: string
  entries: ReadonlyArray<{ dataKey?: unknown; value?: unknown; payload?: unknown }>
  shown: ShownSeries[]
  isDark: boolean
  formatValue: (value: number) => string
}) {
  return (
    <div role="status" className="rounded-control border border-border/70 bg-card px-2.5 py-2 text-label text-foreground shadow-lg">
      {own ?? (
        <>
          <div className="mb-1 font-medium">{title}</div>
          {entries.map((entry) => {
            const found = shown.find(({ item }) => item.key === entry.dataKey)
            const color = found?.item.colorOf ? chartColorBlock(found.item.colorOf(entry.payload as ChartRowBlock), isDark) : found?.color
            return (
              <div key={String(entry.dataKey)} className="flex items-center gap-2 text-muted-foreground">
                <span className="h-2 w-2 rounded-full" style={{ background: color ?? INK }} />
                <span>{found?.item.label ?? String(entry.dataKey)}</span>
                <span className="ml-auto pl-3 tabular-nums text-foreground">
                  {typeof entry.value === 'number' ? formatValue(entry.value) : '—'}
                </span>
              </div>
            )
          })}
        </>
      )}
    </div>
  )
}

export default function ChartCanvasBlock({
  kind,
  data,
  xKey,
  series,
  height = 220,
  formatValue = value => value.toLocaleString(appLocaleBlock(), { maximumFractionDigits: chartFineDecimalsBlock(value, 3) }),
  formatX = value => String(value),
  formatXTitle = formatX,
  band,
  marks = [],
  edge,
  strip,
  spans,
  callouts,
  yDomain,
  x = {},
  y = {},
  gaps = false,
  tooltip,
  tooltipOnTop = false,
  onPick,
  bars = {},
  bare = false,
  grid = !bare,
  small = false,
}: ChartBlockProps) {
  const { hostRef, isDark } = useDarkModeClassBlock<HTMLDivElement>()
  const grown = useTextGrowthBlock().small
  /** The row the tooltip is about: what Enter opens, as a click does. */
  const rowNow = useRef<ChartRowBlock | null>(null)
  const [isNarrow, setNarrow] = useState(false)
  const [held, setHeld] = useState<ChartHeldBlock | null>(null)
  const gradientId = useId().replace(/:/g, '')
  const shown = chartShownSeriesBlock(series, isDark)
  const drawOf = (item: ChartSeriesBlock) => item.draw ?? kind
  const allBars = shown.every(({ item }) => drawOf(item) === 'bar')
  const anyBars = shown.some(({ item }) => drawOf(item) !== 'line' && drawOf(item) !== 'points')
  const faint = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.07)'
  const look: ChartLook = { isDark, faint, tick: { fontSize: (small ? 10 : 11) * grown, fill: INK }, grown }
  const tint = isDark ? 'rgba(242,166,0,0.10)' : 'rgba(242,166,0,0.12)'

  const body = (
    <>
      {shown.some(({ item }) => item.fade) && drawFades(shown, gradientId)}
      {grid && <CartesianGrid vertical={false} stroke={faint} syncWithTicks={!!edge || !!spans || !!callouts} />}
      {drawXAxis({ xKey, x: strip ? { ...x, labelGap: CHART_STRIP_HEIGHT_BLOCK + 4 } : x, formatX, bare }, look)}
      {drawYAxis({ y, yDomain, formatValue }, anyBars, look)}
      {band && <ReferenceArea y1={band.from} y2={band.to} fill={tint} stroke="none" ifOverflow="extendDomain" label={{ value: band.label, position: 'insideBottomLeft', fontSize: 11, fill: INK }} />}
      {spans && <ChartSpansBlock spans={spans} isDark={isDark} />}
      {marks.map((mark, index) => drawMark(mark, index, look))}
      <Tooltip
        cursor={allBars ? { fill: faint } : { stroke: INK, strokeWidth: 1, strokeDasharray: '3 3' }}
        position={tooltipOnTop ? { y: 0 } : undefined} offset={tooltipOnTop ? 18 : undefined}
        isAnimationActive={false} filterNull={!tooltip} // words of its own speak for the whole row, so also for one this line has no amount on
        content={({ active, payload, label }) => {
          rowNow.current = active && payload?.length ? payload[0].payload as ChartRowBlock : null
          if (!active || !payload?.length) return null
          const own = tooltip?.(payload[0].payload as ChartRowBlock)
          if (tooltip && !own) return null
          return <ChartTooltipCard own={own} title={formatXTitle(label as string | number)} entries={payload} shown={shown} isDark={isDark} formatValue={formatValue} />
        }}
      />
      {shown.map(one => drawSeries(one, { kind, data, isDark, gaps, maxBarWidth: bars.maxWidth, gradientId }))}
      {edge && <ChartEdgeWordsBlock items={edge} isNarrow={isNarrow} isDark={isDark} fontSize={look.tick.fontSize} />}
      {(callouts || spans) && <ChartCalloutsBlock callouts={callouts ?? []} spans={spans ?? []} line={linePoints(data, xKey, shown.filter(({ item }) => drawOf(item) === 'line').map(({ item }) => item.key))} isDark={isDark} fontSize={look.tick.fontSize} />}
      {strip && <ChartStripMarksBlock strip={strip} isDark={isDark} fontSize={look.tick.fontSize} onHold={setHeld} />}
    </>
  )

  const labelled = !!edge || !!spans || !!callouts || shown.some(({ item }) => item.valueLabel) || marks.some(mark => mark.label && (mark.kind === 'dot' || overPlot(mark)))
  const common = {
    data,
    'aria-label': data.length > 0 ? chartNameBlock(kind, shown.map(({ item }) => item.label), formatXTitle(data[0][xKey] ?? ''), formatXTitle(data[data.length - 1][xKey] ?? ''), !!onPick) : undefined,
    margin: { top: labelled ? 18 : 8, right: edge ? chartEdgeWidthBlock(isNarrow) : 8, bottom: x.hide ? 8 : 0, left: 0 },
    barCategoryGap: bars.spacing ?? '28%',
    barGap: bars.gap ?? 2,
    // A loss hangs below zero in a stack; it does not eat into the gains.
    stackOffset: 'sign' as const,
    className: onPick && '',
    onClick: onPick && ((state: { activeTooltipIndex?: unknown } | undefined) => {
      const row = data[Number(state?.activeTooltipIndex ?? NaN)]
      if (row) onPick(row)
    }),
  }
  const fill = height === 'fill'
  return (
    <div
      ref={hostRef}
      onKeyDown={onPick && ((event) => {
        if (event.key !== 'Enter' || !rowNow.current) return
        event.preventDefault()
        onPick(rowNow.current)
      })}
      className={cn(fill && 'flex min-h-0 flex-1 flex-col')}
    >
      {!bare && shown.length > 1 && <ChartLegendBlock className="mb-2" items={shown.map(({ item, color }) => ({ label: item.label, color }))} />}
      {/* Filling: placed by its edges, since a height in percent is nothing inside a box sized by its neighbours. */}
      <div className={cn('relative', fill && 'min-h-0 flex-1 [&>*]:!absolute [&>*]:inset-0')} style={fill ? undefined : { height }}>
        <ResponsiveContainer width="100%" height="100%" onResize={edge && (width => setNarrow(width < CHART_NARROW_BLOCK))}>
          {/* Bars alone get the column tint under the pointer; anything with a line gets a hairline. */}
          {allBars ? <BarChart {...common}>{body}</BarChart> : <ComposedChart {...common}>{body}</ComposedChart>}
        </ResponsiveContainer>
        {held?.item.tip && <ChartHeldCardBlock held={held}><ChartTooltipCard own={held.item.tip} title="" entries={[]} shown={shown} isDark={isDark} formatValue={formatValue} /></ChartHeldCardBlock>}
      </div>
    </div>
  )
}
