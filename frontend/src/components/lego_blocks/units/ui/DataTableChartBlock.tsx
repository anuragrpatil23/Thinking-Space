import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Check } from 'lucide-react'
import { useTabLayoutBlock } from '@/components/lego_blocks/hooks/useTabLayoutBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { ChartBlock, type ChartMarkBlock, type ChartRowBlock, type ChartSeriesBlock } from '@/components/lego_blocks/units/ui/ChartBlock'
import { CHART_SERIES_COLORS_BLOCK } from '@/components/lego_blocks/units/ui/ChartCanvasBlock'
import { FOCUS_RING_CLASS_BLOCK } from '@/components/lego_blocks/units/ui/selectedStyleBlock'
import { WorkspaceSegmentedBlock } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import {
  isInTableChartBarBlock,
  settledTableChartBlock,
  tableChartDataBlock,
  whyNotTableChartBlock,
  type TableChartBarBlock,
  type TableChartChoiceBlock,
  type TableChartFieldBlock,
  type TableChartKindBlock,
  type TableChartMeasureBlock,
} from '@/services/lego_blocks/units/tableChartBlock'
import { cn } from '@/lib/utils'

const KINDS: Array<{ kind: TableChartKindBlock; label: string; drawing: ReactNode }> = [
  { kind: 'stack', label: 'Stacked', drawing: <path d="M3 9h4v7H3zM3 4h4v4H3zM9 7h4v9H9zM9 1h4v5H9zM15 11h4v5h-4zM15 7h4v3h-4z" /> },
  { kind: 'side', label: 'Side by side', drawing: <path d="M2 6h3v10H2zM6 9h3v7H6zM12 2h3v14h-3zM16 7h3v9h-3z" /> },
  { kind: 'share', label: 'Share', drawing: <path d="M3 8h4v8H3zM3 1h4v6H3zM9 11h4v5H9zM9 1h4v9H9zM15 5h4v11h-4zM15 1h4v3h-4z" /> },
  { kind: 'line', label: 'Line', drawing: <path d="M2 13 8 6l5 4 7-8" fill="none" stroke="currentColor" strokeWidth="2" /> },
  { kind: 'area', label: 'Area', drawing: <path d="M2 16v-5l6-5 5 3 7-7v14z" /> },
]
/** A table narrower than this has no room for the choices beside a chart: they go under it. */
const BESIDE_FROM = 640
/** The amounts' own room at the left of each chart; names under a pair of X columns line up with it. */
const AXIS_WIDTH = 56
const short = (words: string) => (words.length > 16 ? `${words.slice(0, 15)}…` : words)
const joined = (names: string[]) => (names.length < 2 ? names[0] ?? '' : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`)

/** One choice at the side: a line, ticked when it is on, unless it has a drawing of its own. What makes no sense now is faint and says why. */
function Choice({ on, mark, drawing, whyNot, isLine, onClick, children }: { on: boolean; isLine: boolean; mark?: ReactNode; drawing?: ReactNode; whyNot?: string | null; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-disabled={whyNot ? true : undefined}
      title={whyNot ?? undefined}
      onClick={() => { if (!whyNot) onClick() }}
      className={cn('flex min-h-7 items-center gap-1.5 rounded-control px-2 py-0.5 text-left text-body', isLine ? 'ltm-touch-reach min-h-8 shrink-0 whitespace-nowrap' : 'w-full', FOCUS_RING_CLASS_BLOCK, on ? 'ltm-on font-medium' : whyNot ? 'cursor-default text-muted-foreground/70' : 'text-foreground hover:bg-muted')}
    >
      <span className={cn('flex shrink-0 justify-center tabular-nums', !isLine && (drawing ? 'w-[18px]' : 'w-4'))}>{drawing ?? (on ? mark ?? <Check aria-hidden className="h-3.5 w-3.5" strokeWidth={2.4} /> : null)}</span>
      <span className="flex min-w-0 flex-1 items-center gap-2">{children}</span>
      {whyNot && <span className="sr-only">{whyNot}</span>}
    </button>
  )
}
/** A name too long for its place is cut, and whole under the pointer. */
const Name = ({ children }: { children: string }) => (
  <span className="truncate" onPointerEnter={(event) => { const own = event.currentTarget; own.title = own.scrollWidth > own.clientWidth ? children : '' }}>{children}</span>
)
const Part = ({ title, isLine, children }: { title: string; isLine: boolean; children: ReactNode }) => (
  <div role="group" aria-label={title} className={cn(isLine && 'flex items-center')}>
    <h3 className={cn('px-2 text-label font-semibold text-muted-foreground', isLine ? 'w-[76px] shrink-0 leading-tight' : 'mb-1')}>{title}</h3>
    <div className={isLine ? 'ltm-table-line min-w-0 flex-1 py-1.5' : 'grid grid-cols-[minmax(0,1fr)] gap-px'}>{children}</div>
  </div>
)

/**
 * The other side of the shared table: its rows as a chart. The choices stand at
 * the left, one per line, and in a narrow table or on a phone under the chart, each group a line
 * that scrolls sideways; a click on a bar goes back to the table with that
 * bar's rows. DataTableBlock turns to it; nothing else should.
 */
export default function DataTableChartBlock<T>({ rows, rowWord, isPicked, totals = 0, onAllRows, fields, measures, choice: asked, onChoice, onShowRows }: {
  /** The rows the table shows now, or those selected in it. */
  rows: T[]
  /** What the rows are, as the table says it. */
  rowWord: string
  isPicked: boolean
  /** How many rows are totals of others and so are not in `rows`. */
  totals?: number
  onAllRows: () => void
  fields: Array<TableChartFieldBlock<T>>
  measures: Array<TableChartMeasureBlock<T>>
  choice: TableChartChoiceBlock
  onChoice: (next: TableChartChoiceBlock) => void
  /** A bar was pressed: its rows, and its name. */
  onShowRows: (rows: T[], label: string) => void
}) {
  const [hidden, setHidden] = useState<{ split: string | null; keys: ReadonlySet<string> }>({ split: null, keys: new Set() })
  const { isPhone } = useTabLayoutBlock()
  const box = useRef<HTMLDivElement>(null)
  const side = useRef<HTMLDivElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const [isTight, setIsTight] = useState(false)
  /** What the choices beside the chart are taller by: the chart takes it, down to the card's foot. */
  const [spare, setSpare] = useState(0)
  useLayoutEffect(() => {
    const own = box.current
    if (!own || !side.current || !body.current) return
    const measure = () => {
      setIsTight(own.offsetWidth > 0 && own.offsetWidth < BESIDE_FROM)
      const isBeside = side.current && body.current && side.current.getBoundingClientRect().right <= body.current.getBoundingClientRect().left
      const more = isBeside ? side.current!.offsetHeight - body.current!.offsetHeight : 0
      setSpare(now => (isBeside ? (Math.abs(more) < 6 ? now : Math.max(0, now + more)) : 0))
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    for (const part of [own, side.current, body.current]) observer.observe(part)
    return () => observer.disconnect()
  }, [])
  const isNarrow = isPhone || isTight
  const [lit, setLit] = useState<string | null>(null)
  const x = useMemo(() => asked.x.flatMap(key => fields.find(field => field.key === key) ?? []), [asked.x, fields])
  const y = useMemo(() => measures.filter(measure => asked.y.includes(measure.key)), [asked.y, measures])
  const split = fields.find(field => field.key === asked.split) ?? null
  const off = hidden.split === asked.split ? hidden.keys : NONE
  const data = useMemo(() => tableChartDataBlock({ rows, x, y, split, how: asked.how, off }), [rows, x, y, split, asked.how, off])
  const isTime = x.length === 1 && x[0].isDate
  const choice = settledTableChartBlock(asked, isTime, data.hasNegative)
  const change = (patch: Partial<TableChartChoiceBlock>) => onChoice({ ...choice, ...patch })

  const pickX = (field: TableChartFieldBlock<T>) => {
    const isOn = choice.x.includes(field.key)
    if (isOn) { if (choice.x.length > 1) change({ x: choice.x.filter(key => key !== field.key) }); return }
    // The name is one bar per row: nothing stands within it.
    const others = field.isName ? [] : choice.x.filter(key => !fields.find(entry => entry.key === key)?.isName)
    change({ x: [...others, field.key].slice(-2), split: choice.split === field.key ? null : choice.split })
  }
  const pickY = (key: string) => {
    const next = choice.y.includes(key) ? choice.y.filter(entry => entry !== key) : measures.map(measure => measure.key).filter(entry => entry === key || choice.y.includes(entry))
    if (next.length) change({ y: next })
  }
  const toggle = (key: string) => {
    const keys = new Set(off)
    if (!keys.delete(key)) keys.add(key)
    // The last one stays: an empty chart says nothing.
    if (keys.size < data.series.length) setHidden({ split: asked.split, keys })
  }

  const nameOf = (field: TableChartFieldBlock<T>, value: string) => (value === '' ? '(Blanks)' : field.say(value))
  const labelOf = (bar: TableChartBarBlock) => bar.parts.map((part, at) => nameOf(x[at], part)).join(', ')
  const bars = new Map(data.bars.map(bar => [bar.id, bar]))
  const showRows = (bar: TableChartBarBlock) => {
    const found = rows.filter(row => isInTableChartBarBlock(row, bar, x, split, data.series, off))
    if (found.length) onShowRows(found, labelOf(bar))
  }

  const isPiled = choice.kind === 'stack' || choice.kind === 'share' || choice.kind === 'area'
  const colours = CHART_SERIES_COLORS_BLOCK
  const inUse = data.series.flatMap((one, at) => (off.has(one.key) ? [] : [{ ...one, at }]))
  const hasFew = data.bars.length <= (isNarrow ? 6 : 14)
  const isTilted = !isTime && (data.bars.length > (isNarrow ? 5 : 12) || (data.bars.length > (isNarrow ? 3 : 6) && data.bars.some(bar => labelOf(bar).length > (isNarrow ? 10 : 14))))
  const plotHeight = (y.length === 1 ? (isNarrow ? 260 : 400) : y.length === 2 ? (isNarrow ? 180 : 220) : 150) + Math.floor(spare / y.length)
  const title = `${joined(y.map(measure => measure.name))} by ${joined(x.map(field => field.name.toLowerCase()))}`

  const plots = y.map((measure, at) => {
    const isLast = at === y.length - 1
    const shareOf = (bar: TableChartBarBlock, value: number) => (choice.kind === 'share' ? (bar.totals[at] ? value / bar.totals[at] * 100 : 0) : value)
    const points: ChartRowBlock[] = data.bars.map(bar => ({ id: bar.id, ...Object.fromEntries(inUse.map(one => [`s${one.at}`, shareOf(bar, bar.values[at][one.at])])) }))
    // An area stands on the ones below it: the sums are piled here, the largest drawn first.
    const isArea = choice.kind === 'area'
    if (isArea) data.bars.forEach((bar, index) => { let below = 0; for (const one of inUse) { below += bar.values[at][one.at]; points[index][`s${one.at}`] = below } })
    const series = inUse.map((one, order): ChartSeriesBlock => ({
      key: `s${one.at}`,
      label: one.label || measure.name,
      color: { light: colours.light[one.at], dark: colours.dark[one.at] },
      draw: choice.kind === 'line' ? 'line' : isArea ? 'area' : 'bar',
      shape: 'straight',
      solid: isPiled,
      stack: isPiled && !isArea ? 'all' : undefined,
      round: isPiled && order < inUse.length - 1 ? 'none' : 'top',
      opacity: lit !== null && lit !== one.key ? 0.2 : undefined,
    }))
    // Pinned to the bar's own place: a label hung on one part of a stack goes astray where that part is empty.
    const totals = hasFew && choice.kind === 'stack' && !data.hasNegative
      ? data.bars.flatMap((bar): ChartMarkBlock[] => (bar.totals[at] ? [{ kind: 'dot', key: bar.id, x: bar.id, y: bar.totals[at], size: 0, label: measure.say(bar.totals[at]) }] : [])) : undefined
    const axis = (value: number) => (choice.kind === 'share' ? `${Math.round(value)}%` : value.toLocaleString(undefined, { notation: Math.abs(value) >= 10_000 ? 'compact' : 'standard', maximumFractionDigits: 1 }))
    return (
      <div key={measure.key}>
        {y.length > 1 && <h4 className="mt-3 text-body font-semibold">{measure.name}</h4>}
        <ChartBlock
          bare
          grid
          kind="bar"
          data={points}
          xKey="id"
          series={isArea ? [...series].reverse() : series}
          height={plotHeight + (isLast ? (isTilted ? 70 : 22) : 0)}
          formatX={(id) => { const bar = bars.get(String(id)); return bar ? short(nameOf(x[x.length - 1], bar.parts[x.length - 1])) : '' }}
          x={{ hide: !isLast, tilt: isTilted, minGap: 6 }}
          y={{ format: axis, width: AXIS_WIDTH, domain: choice.kind === 'share' ? [0, 100] : [low => Math.min(0, low), 'auto'] }}
          marks={totals}
          bars={{ maxWidth: 56 }}
          onPick={(row) => { const bar = bars.get(String(row.id)); if (bar) showRows(bar) }}
          tooltip={(row) => {
            const bar = bars.get(String(row.id))
            if (!bar) return null
            const parts = split ? inUse.map(one => ({ ...one, value: bar.values[at][one.at] })).filter(one => one.value !== 0).reverse() : []
            const hasTotal = !split || !(choice.how === 'average' && measure.of)
            return (
              <div className="min-w-[140px] tabular-nums">
                <p className="mb-1 font-medium">{labelOf(bar)}</p>
                {parts.map(one => (
                  <p key={one.key} className="flex items-center gap-2 text-muted-foreground">
                    <i aria-hidden className="h-2.5 w-2.5 rounded-[3px] dark:hidden" style={{ background: colours.light[one.at] }} />
                    <i aria-hidden className="hidden h-2.5 w-2.5 rounded-[3px] dark:block" style={{ background: colours.dark[one.at] }} />
                    {one.label}<span className="ml-auto pl-4 text-foreground">{measure.say(one.value)}{choice.kind === 'share' && bar.totals[at] ? ` (${Math.round(one.value / bar.totals[at] * 100)}%)` : ''}</span>
                  </p>
                ))}
                {hasTotal && <p className="flex pt-0.5 font-semibold">{split ? 'Total' : measure.name}<span className="ml-auto pl-4">{measure.say(bar.totals[at])}</span></p>}
              </div>
            )
          }}
        />
      </div>
    )
  })

  // Two X columns: the first one's names, each under its own bars.
  const runs: Array<{ value: string; count: number }> = []
  if (x.length > 1) for (const bar of data.bars) { const last = runs[runs.length - 1]; if (last?.value === bar.parts[0]) last.count += 1; else runs.push({ value: bar.parts[0], count: 1 }) }

  return (
    <div ref={box} data-not-text="" className={cn('flex', isNarrow ? 'flex-col-reverse' : 'flex-wrap')}>
      <div className={isNarrow ? 'min-w-0 border-t border-border/70 px-1.5 py-3' : 'w-max min-w-[204px] max-w-[260px] shrink-0 border-r border-border/70 px-2.5 py-4'}>
        <div ref={side} className={cn('flex flex-col', !isNarrow && 'gap-3.5')}>
        <Part isLine={isNarrow} title="X axis">
          {fields.map((field) => {
            const at = choice.x.indexOf(field.key)
            return <Choice isLine={isNarrow} key={field.key} on={at >= 0} mark={choice.x.length > 1 ? at + 1 : undefined} onClick={() => pickX(field)}><Name>{field.name}</Name></Choice>
          })}
        </Part>
        <Part isLine={isNarrow} title="Y axis">
          {measures.map(measure => <Choice isLine={isNarrow} key={measure.key} on={choice.y.includes(measure.key)} onClick={() => pickY(measure.key)}><Name>{measure.name}</Name></Choice>)}
        </Part>
        <Part isLine={isNarrow} title="Split by colour">
          <Choice isLine={isNarrow} on={!split} onClick={() => change({ split: null })}>Nothing</Choice>
          {fields.filter(field => !field.isName && !field.isDate).map(field => (
            <Choice isLine={isNarrow} key={field.key} on={choice.split === field.key} whyNot={choice.x.includes(field.key) ? 'It is on the X axis' : null} onClick={() => change({ split: field.key })}><Name>{field.name}</Name></Choice>
          ))}
        </Part>
        <Part isLine={isNarrow} title="Drawn as">
          {KINDS.map(({ kind, label, drawing }) => (
            <Choice isLine={isNarrow} key={kind} on={choice.kind === kind} whyNot={whyNotTableChartBlock(kind, { choice, isTime, hasNegative: data.hasNegative })} onClick={() => change({ kind })} drawing={<svg aria-hidden viewBox="0 0 22 17" className="h-3.5 w-[18px] shrink-0" fill="currentColor">{drawing}</svg>}>
              {kind === 'stack' && !split ? 'Bars' : label}
            </Choice>
          ))}
        </Part>
        <Part isLine={isNarrow} title="Count up">
          <div className="px-2"><WorkspaceSegmentedBlock size="sm" ariaLabel="Count up" value={choice.how} onChange={how => change({ how })} options={[{ value: 'sum', label: 'Total' }, { value: 'average', label: 'Average' }]} /></div>
        </Part>
        </div>
      </div>
      <div className={isNarrow ? 'min-w-0 px-3.5 py-3.5' : 'min-w-[min(100%,380px)] flex-1 px-5 py-4'}>
        <div ref={body}>
        <div className="flex flex-wrap items-start gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="text-section font-semibold">{title}</h2>
            <p className="text-label text-muted-foreground">
              {isPicked ? `From the ${rows.length.toLocaleString()} ${rowWord} you selected` : `From all ${rows.length.toLocaleString()} ${rowWord} shown`}
              {totals > 0 && `, without ${totals.toLocaleString()} that ${totals === 1 ? 'totals' : 'total'} the rows under ${totals === 1 ? 'it' : 'them'}`}
              {choice.how === 'average' && ', averages'}{choice.kind === 'share' && ', each as a share of its bar'}
              {data.left > 0 && `. The ${isTime ? 'latest' : 'largest'} ${data.bars.length}; ${data.left.toLocaleString()} more are left out`}
            </p>
          </div>
          {isPicked && <Button variant="outline" size="sm" onClick={onAllRows}>Use all rows</Button>}
        </div>
        {split && (
          <div role="group" aria-label={split.name} className="-ml-2 mt-2 flex flex-wrap gap-1">
            {data.series.map((one, at) => {
              const isOn = !off.has(one.key)
              return (
                <Button
                  key={one.key}
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-pressed={isOn}
                  onClick={() => toggle(one.key)}
                  onPointerEnter={() => setLit(isOn ? one.key : null)}
                  onPointerLeave={() => setLit(null)}
                  className={cn('bg-transparent px-2 font-normal shadow-none', !isOn && 'text-muted-foreground line-through')}
                >
                  <i aria-hidden className={cn('h-2.5 w-2.5 rounded-[3px] dark:hidden', !isOn && 'opacity-40')} style={{ background: colours.light[at] }} />
                  <i aria-hidden className={cn('hidden h-2.5 w-2.5 rounded-[3px] dark:block', !isOn && 'opacity-40')} style={{ background: colours.dark[at] }} />
                  {one.label}
                </Button>
              )
            })}
          </div>
        )}
        {rows.length === 0 ? <p className="py-20 text-center text-body text-muted-foreground">No rows to draw. Clear the search or the filter.</p> : (
          <div className="mt-2">
            {plots}
            {runs.length > 0 && (
              <div className="flex text-label font-semibold" style={{ marginLeft: AXIS_WIDTH, marginRight: 8 }}>
                {runs.map((run, at) => <span key={run.value} className={cn('min-w-0 truncate px-1 pt-1 text-center', at > 0 && 'border-l border-border')} style={{ flex: run.count }}>{nameOf(x[0], run.value)}</span>)}
              </div>
            )}
            {/* What a click on a bar does, for the keyboard and a screen reader. */}
            <ul aria-label={title} className="sr-only focus-within:not-sr-only focus-within:mt-3 focus-within:flex focus-within:flex-wrap focus-within:gap-1.5">
              {data.bars.map(bar => (
                <li key={bar.id}><Button variant="outline" size="sm" onClick={() => showRows(bar)}>{labelOf(bar)}: {y.map((measure, at) => measure.say(bar.totals[at])).join(', ')}</Button></li>
              ))}
            </ul>
          </div>
        )}
        </div>
      </div>
    </div>
  )
}

const NONE: ReadonlySet<string> = new Set()
