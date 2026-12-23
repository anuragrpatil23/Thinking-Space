import { useMemo, useState, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, ChartColumn, Columns3, EyeOff, ListRestart, type LucideIcon } from 'lucide-react'
import { InputBlock } from '@/components/lego_blocks/units/ui/ControlsBlock'
import { CheckboxBlock, SearchFieldBlock } from '@/components/lego_blocks/units/ui/FieldsBlock'
import { PopoverBlock } from '@/components/lego_blocks/units/ui/PopoverBlock'
import type { TableFilterChoiceBlock, TableRangeBlock } from '@/services/lego_blocks/units/tableFiltersBlock'
import type { TableColumnKindBlock } from '@/services/lego_blocks/units/tableValuesBlock'
import { cn } from '@/lib/utils'

/** More values than this are not listed at once: the search finds the rest. */
const LISTED = 200
/** Up to this many values are seen at a glance and need no search. */
const NO_SEARCH = 10

const SORT_WORDS: Record<TableColumnKindBlock, [string, string]> = {
  text: ['A to Z', 'Z to A'],
  number: ['Smallest first', 'Largest first'],
  date: ['Oldest first', 'Newest first'],
}
export const tableSortWordsBlock = (kind: TableColumnKindBlock, direction: 'asc' | 'desc') => SORT_WORDS[kind][direction === 'asc' ? 0 : 1]

const ROW = 'flex w-full items-center gap-2 rounded-control px-2.5 py-1.5 text-left text-body text-foreground hover:bg-muted focus-visible:bg-muted focus-visible:outline-none disabled:text-muted-foreground/70 disabled:hover:bg-transparent'
const Part = ({ title, children }: { title?: string; children: ReactNode }) => (
  <div className="border-b border-border/70 py-1 last:border-b-0">
    {title && <p className="px-2.5 pb-0.5 pt-1 text-caption font-semibold text-muted-foreground">{title}</p>}
    {children}
  </div>
)
const Item = ({ icon: Icon, onClick, children }: { icon: LucideIcon; onClick: () => void; children: ReactNode }) => (
  <button type="button" onClick={onClick} className={ROW}><Icon aria-hidden className="h-4 w-4 text-muted-foreground" />{children}</button>
)

/** "More than" and "less than" for a column of numbers. */
function RangeFields({ range, onRange }: { range: TableRangeBlock; onRange: (next: TableRangeBlock) => void }) {
  const [typed, setTyped] = useState({ more: range.more?.toString() ?? '', less: range.less?.toString() ?? '' })
  const field = (side: 'more' | 'less', label: string) => (
    <label className="flex items-center justify-between gap-3 px-2.5 py-1 text-body">
      {label}
      <InputBlock
        inputMode="decimal"
        className="w-28 text-right tabular-nums"
        value={typed[side]}
        onChange={(event) => {
          const words = event.target.value
          setTyped(before => ({ ...before, [side]: words }))
          const value = Number(words.replace(/[,\s$€£%]/g, ''))
          if (words.trim() === '' || Number.isFinite(value)) onRange({ ...range, [side]: words.trim() === '' ? undefined : value })
        }}
      />
    </label>
  )
  return <>{field('more', 'More than')}{field('less', 'Less than')}</>
}

/**
 * What a heading's arrow opens: sort, filter, hide. A filter lists the
 * column's values with how many rows each has; ticking some shows only those,
 * at once, and the menu stays open. Numbers get "More than" and "Less than".
 * Under the heading on a computer, a sheet from the bottom on a phone.
 * DataTableBlock opens it; nothing else should.
 */
export default function DataTableHeadingMenuBlock({
  title, kind, anchor, choices, ticked, label, onTick, range, onRange, direction, onSort, onChart, onHide, onColumns, onClose, asSheet,
}: {
  title: string
  kind: TableColumnKindBlock
  /** The heading it hangs under. */
  anchor: Element
  /** The column's values; left out for a column with none to tick. */
  choices?: TableFilterChoiceBlock[]
  /** The values ticked; `null` when the column is not filtered. */
  ticked: readonly string[] | null
  label: (value: string) => string
  /** The values ticked now; `null` clears the column's filter. */
  onTick: (next: string[] | null) => void
  range?: TableRangeBlock
  onRange?: (next: TableRangeBlock | null) => void
  /** How this column is sorted now. */
  direction: 'asc' | 'desc' | null
  /** `null` goes back to the order the rows came in. */
  onSort?: (direction: 'asc' | 'desc' | null) => void
  onChart?: () => void
  onHide?: () => void
  /** Opens the list of columns in place of this menu. */
  onColumns?: () => void
  onClose: () => void
  asSheet: boolean
}) {
  const [words, setWords] = useState('')
  const named = (value: string) => (value === '' ? '(Blanks)' : label(value))
  const visible = useMemo(() => {
    const find = words.trim().toLowerCase()
    return find ? (choices ?? []).filter(choice => named(choice.value).toLowerCase().includes(find)) : choices ?? []
  }, [choices, words]) // eslint-disable-line react-hooks/exhaustive-deps -- `named` follows `label`, given once per open
  const isFiltered = ticked !== null || range?.more !== undefined || range?.less !== undefined
  const then = (act: () => void) => () => { act(); onClose() }

  return (
    <PopoverBlock
      anchor={anchor}
      onClose={onClose}
      label={`${title}: sort and filter`}
      width={272}
      maxHeight={() => Math.min(480, window.innerHeight * 0.8)}
      scroll={false}
      asSheet={asSheet}
      className={cn('px-1.5 py-0.5', asSheet ? 'rounded-t-panel' : 'rounded-control')}
    >
      {onSort && (
        <Part title="Sort">
          <Item icon={ArrowUp} onClick={then(() => onSort('asc'))}>{tableSortWordsBlock(kind, 'asc')}</Item>
          <Item icon={ArrowDown} onClick={then(() => onSort('desc'))}>{tableSortWordsBlock(kind, 'desc')}</Item>
          {direction !== null && <Item icon={ListRestart} onClick={then(() => onSort(null))}>Original order</Item>}
        </Part>
      )}
      {(choices || onRange) && (
        <div className="flex min-h-0 flex-1 flex-col border-b border-border/70 py-1 last:border-b-0">
          <p className="px-2.5 pb-0.5 pt-1 text-caption font-semibold text-muted-foreground">Filter</p>
          {onRange && <RangeFields range={range ?? {}} onRange={onRange} />}
          {choices && choices.length > NO_SEARCH && (
            <div className="px-1 pb-1"><SearchFieldBlock value={words} onChange={setWords} placeholder="Search" autoFocus={!asSheet} className="max-w-none" /></div>
          )}
          {choices && (
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
              {visible.slice(0, LISTED).map(choice => (
                <label key={choice.value} className="flex items-center gap-2.5 rounded-control px-2.5 py-1.5 text-body hover:bg-muted">
                  <CheckboxBlock
                    checked={ticked?.includes(choice.value) ?? false}
                    onChange={next => onTick(next ? [...(ticked ?? []), choice.value] : (ticked ?? []).filter(value => value !== choice.value))}
                    ariaLabel={named(choice.value)}
                  />
                  <span className={cn('min-w-0 flex-1 truncate', choice.value === '' && 'text-muted-foreground')}>{named(choice.value)}</span>
                  <span className="shrink-0 tabular-nums text-caption text-muted-foreground">{choice.count.toLocaleString()}</span>
                </label>
              ))}
              {visible.length > LISTED && <p className="px-2.5 py-1.5 text-label text-muted-foreground">{(visible.length - LISTED).toLocaleString()} more: search to see them.</p>}
              {visible.length === 0 && <p className="px-2.5 py-2 text-body text-muted-foreground">{choices.length ? 'Nothing matches.' : 'No values to filter by.'}</p>}
            </div>
          )}
          <button type="button" disabled={!isFiltered} onClick={() => { onTick(null); onRange?.(null); onClose() }} className={ROW}>Clear filter</button>
        </div>
      )}
      {(onHide || onColumns || onChart) && (
        <Part>
          {onChart && <Item icon={ChartColumn} onClick={then(onChart)}>Chart this column</Item>}
          {onHide && <Item icon={EyeOff} onClick={then(onHide)}>Hide column</Item>}
          {onColumns && <Item icon={Columns3} onClick={onColumns}>Columns…</Item>}
        </Part>
      )}
    </PopoverBlock>
  )
}

/** Which columns show, ticked; the menu stays open while several are changed. */
export function DataTableColumnsMenuBlock({ anchor, columns, hidden, onToggle, onReset, onClose }: {
  anchor: Element
  columns: Array<{ key: string; name: string }>
  hidden: readonly string[]
  onToggle: (key: string, isShown: boolean) => void
  /** Given once something was changed: order, widths, sort and columns as the table had them. */
  onReset?: () => void
  onClose: () => void
}) {
  return (
    <PopoverBlock anchor={anchor} onClose={onClose} label="Columns" width={240} maxHeight={() => Math.min(480, window.innerHeight * 0.8)} className="rounded-control p-1.5">
      {columns.map(column => (
        <label key={column.key} className="flex items-center gap-2.5 rounded-control px-2.5 py-1.5 text-body hover:bg-muted">
          <CheckboxBlock checked={!hidden.includes(column.key)} onChange={next => onToggle(column.key, next)} ariaLabel={column.name} />
          <span className="min-w-0 flex-1 truncate">{column.name}</span>
        </label>
      ))}
      <div className="mt-1 border-t border-border/70 pt-1">
        <button type="button" disabled={!onReset} onClick={() => { onReset?.(); onClose() }} className={ROW}><ListRestart aria-hidden className="h-4 w-4 text-muted-foreground" />Put everything back</button>
      </div>
    </PopoverBlock>
  )
}
