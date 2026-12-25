import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useTabLayoutBlock } from '@/components/lego_blocks/hooks/useTabLayoutBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import {
  isInTableChartBarBlock,
  sayTableChartOthersBlock,
  sayTableChartTotalBlock,
  settledTableChartBlock,
  tableChartBarNamesBlock,
  tableChartColourBlock,
  tableChartDataBlock,
  type TableChartBarBlock,
  type TableChartChoiceBlock,
  type TableChartFieldBlock,
  type TableChartMeasureBlock,
} from '@/services/lego_blocks/units/tableChartBlock'
import { TableChartChoicesBlock } from '@/components/lego_blocks/units/ui/TableChartChoicesBlock'
import { TableChartPlotsBlock, tableChartAxisWordsBlock, type TableChartDrawnBlock } from '@/components/lego_blocks/units/ui/TableChartPlotsBlock'
import { cn } from '@/lib/utils'

/** A table narrower than this has no room for the choices beside a chart: they go under it. */
const BESIDE_FROM = 640
const joined = (names: string[]) => (names.length < 2 ? names[0] ?? '' : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`)

/** Where the choices stand and how much room the chart has: they go under it when the table is narrow. */
function useChartRoom() {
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
  return { box, side, body, isTight, spare }
}

/** The colours, each a switch: on two lines at most, which slide in a narrow table when they are longer. */
function Legend<T>({ chart, onToggle, onLit }: { chart: TableChartDrawnBlock<T>; onToggle: (key: string) => void; onLit: (key: string | null) => void }) {
  const { split, data, off, isNarrow } = chart
  if (!split) return null
  return (
    <div role="group" aria-label={split.name} className={cn('-ml-2 mt-2 flex gap-1', isNarrow ? 'grid auto-cols-max grid-flow-col grid-rows-2 justify-start overflow-x-auto [scrollbar-width:none]' : 'flex-wrap')}>
      {data.series.map((one, at) => {
        const isOn = !off.has(one.key)
        const colour = tableChartColourBlock(one.key, at)
        return (
          <Button
            key={one.key}
            type="button"
            variant="outline"
            size="sm"
            aria-pressed={isOn}
            title={one.label}
            onClick={() => onToggle(one.key)}
            onPointerEnter={() => onLit(isOn ? one.key : null)}
            onPointerLeave={() => onLit(null)}
            className={cn('bg-transparent px-2 font-normal shadow-none', isNarrow ? 'max-w-[180px] justify-self-start' : 'max-w-[calc(25%-4px)]', !isOn && 'text-muted-foreground line-through')}
          >
            <i aria-hidden className={cn('h-2.5 w-2.5 shrink-0 rounded-[3px] dark:hidden', !isOn && 'opacity-40')} style={{ background: colour.light }} />
            <i aria-hidden className={cn('hidden h-2.5 w-2.5 shrink-0 rounded-[3px] dark:block', !isOn && 'opacity-40')} style={{ background: colour.dark }} />
            <span className="truncate">{one.label}</span>
          </Button>
        )
      })}
    </div>
  )
}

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
  const { box, side, body, isTight, spare } = useChartRoom()
  const isNarrow = isPhone || isTight
  /** For which X columns every bar is asked for. */
  const [allOf, setAllOf] = useState<string | null>(null)
  const hasAll = allOf === asked.x.join()
  const [lit, setLit] = useState<string | null>(null)
  const x = useMemo(() => asked.x.flatMap(key => fields.find(field => field.key === key) ?? []), [asked.x, fields])
  const y = useMemo(() => measures.filter(measure => asked.y.includes(measure.key)), [asked.y, measures])
  const split = fields.find(field => field.key === asked.split) ?? null
  const off = hidden.split === asked.split ? hidden.keys : NONE
  const data = useMemo(() => tableChartDataBlock({ rows, x, y, split, how: asked.how, off, hasAll }), [rows, x, y, split, asked.how, off, hasAll])
  const isTime = x.length === 1 && x[0].isDate
  const choice = settledTableChartBlock(asked, isTime, data.hasNegative, rows.length)

  const toggle = (key: string) => {
    const keys = new Set(off)
    if (!keys.delete(key)) keys.add(key)
    // The last one stays: an empty chart says nothing.
    if (keys.size < data.series.length) setHidden({ split: asked.split, keys })
  }

  const names = useMemo(() => tableChartBarNamesBlock(data.bars, x, rowWord), [data.bars, x, rowWord])
  const labelOf = (bar: TableChartBarBlock) => { const { name, group, more } = names.get(bar.id)!; return `${group ? `${group}, ` : ''}${name}${more ? ` (${more})` : ''}` }
  const showRows = (bar: TableChartBarBlock) => {
    const found = rows.filter(row => isInTableChartBarBlock(row, bar, x, split, data.series, off))
    if (found.length) onShowRows(found, labelOf(bar))
  }
  /** Drawn of the rows themselves, so nothing is summed or left out as a bar. */
  const isOfRows = choice.kind === 'dots' || choice.kind === 'spread'
  const title = choice.kind === 'dots' ? `${y[1].name} against ${y[0].name.toLowerCase()}` : choice.kind === 'spread' ? `${y[0].name}: how it is spread${x[0].isName ? '' : ` by ${x[0].name.toLowerCase()}`}` : `${joined(y.map(measure => measure.name))} by ${joined(x.map(field => field.name.toLowerCase()))}`
  const chart: TableChartDrawnBlock<T> = { rows, name: fields.find(field => field.isName), axisWords: tableChartAxisWordsBlock, showRow: (row, label) => onShowRows([row], label), x, y, split, choice, data, isTime, isNarrow, off, lit, spare, labelOf, showRows, rowWord, showAll: () => setAllOf(asked.x.join()) }

  return (
    <div ref={box} data-not-text="" className={cn('flex', isNarrow ? 'flex-col-reverse' : 'flex-wrap')}>
      <div className={isNarrow ? 'min-w-0 border-t border-border/70 px-1.5 py-3' : 'w-max min-w-[204px] max-w-[260px] shrink-0 border-r border-border/70 px-2.5 py-4'}>
        <div ref={side} className={cn('flex flex-col', !isNarrow && 'gap-3.5')}>
          <TableChartChoicesBlock fields={fields} measures={measures} choice={choice} onChoice={onChoice} isTime={isTime} hasNegative={data.hasNegative} hasSplit={split !== null} rows={rows.length} isNarrow={isNarrow} />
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
              {choice.how === 'average' && !isOfRows && ', averages'}{choice.kind === 'share' && ', each as a share of its bar'}
              {data.left > 0 && !isOfRows && (isTime ? `. The latest ${data.bars.length}; ${data.left.toLocaleString()} more are left out` : `. The ${data.bars.length} largest, and ${sayTableChartOthersBlock(data.left)} in one bar`)}
            </p>
          </div>
          {!isOfRows && (hasAll ? data.bars.length > 30 : data.rest) && <Button variant="outline" size="sm" onClick={() => setAllOf(hasAll ? null : asked.x.join())}>{hasAll ? 'Largest only' : 'Show all'}</Button>}
          {isPicked && <Button variant="outline" size="sm" onClick={onAllRows}>Use all rows</Button>}
        </div>
        {choice.kind !== 'spread' && <Legend chart={chart} onToggle={toggle} onLit={setLit} />}
        {rows.length === 0 ? <p className="py-20 text-center text-body text-muted-foreground">No rows to draw. Clear the search or the filter.</p> : (
          <div className="mt-2">
            <TableChartPlotsBlock chart={chart} />
            {/* What a click on a bar does, for the keyboard and a screen reader. */}
            {!isOfRows && <ul aria-label={title} className="sr-only focus-within:not-sr-only focus-within:mt-3 focus-within:flex focus-within:flex-wrap focus-within:gap-1.5">
              {data.bars.map(bar => (
                <li key={bar.id}><Button variant="outline" size="sm" onClick={() => showRows(bar)}>{labelOf(bar)}: {y.map((measure, at) => sayTableChartTotalBlock(measure, bar.totals[at])).join(', ')}</Button></li>
              ))}
            </ul>}
          </div>
        )}
        </div>
      </div>
    </div>
  )
}

const NONE: ReadonlySet<string> = new Set()
