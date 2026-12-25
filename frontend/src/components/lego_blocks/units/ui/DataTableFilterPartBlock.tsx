import { useMemo, useState, type ReactNode } from 'react'
import { InputBlock } from '@/components/lego_blocks/units/ui/ControlsBlock'
import { CheckboxBlock, SearchFieldBlock } from '@/components/lego_blocks/units/ui/FieldsBlock'
import type { TableFilterChoiceBlock, TableRangeBlock } from '@/services/lego_blocks/units/tableFiltersBlock'
import { readTabNumberBlock } from '@/services/lego_blocks/units/tabFormatBlock'
import { tablePercentBlock } from '@/services/lego_blocks/units/tableValuesBlock'
import { cn } from '@/lib/utils'

/** More values than this are not listed at once: the search finds the rest. */
const LISTED = 200
/** Up to this many values are seen at a glance and need no search. */
export const TABLE_FILTER_NO_SEARCH_BLOCK = 10

/** A row of the shared table's menus. */
export const TABLE_MENU_ROW_CLASS_BLOCK = 'flex w-full items-center gap-2 rounded-control px-2.5 py-1.5 text-left text-body text-foreground hover:bg-muted focus-visible:bg-muted focus-visible:outline-none disabled:text-muted-foreground/70 disabled:hover:bg-transparent [@media(pointer:coarse)]:min-h-11'

/** "More than" and "less than" for a column of numbers; in one that shows 0.4 as 40%, in percent. */
function RangeFields({ range, isShare, onRange }: { range: TableRangeBlock; isShare: boolean; onRange: (next: TableRangeBlock) => void }) {
  const said = (value?: number) => (value === undefined ? '' : isShare ? `${tablePercentBlock(value)}%` : value.toString())
  const [typed, setTyped] = useState({ more: said(range.more), less: said(range.less) })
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
          const value = readTabNumberBlock(words.replace(/[$€£%]/g, ''))
          if (words.trim() === '' || value !== null) onRange({ ...range, [side]: value === null ? undefined : isShare ? value / 100 : value })
        }}
      />
    </label>
  )
  return <>{field('more', 'More than')}{field('less', 'Less than')}</>
}

export interface TableFilterPartBlock {
  /** The column's values; left out for a column with none to tick. */
  choices?: TableFilterChoiceBlock[]
  /** The values ticked; `null` when the column is not filtered. */
  ticked: readonly string[] | null
  label: (value: string) => string
  /** The colour a value has elsewhere on the page: a dot before its name. */
  color?: (value: string) => string | undefined
  /** The values ticked now; `null` clears the column's filter. */
  onTick: (next: string[] | null) => void
  /** Offers "All" at the top: every value ticked, with how many rows that is. */
  all?: { on: boolean; count: number; onChange: (on: boolean) => void }
  range?: TableRangeBlock
  /** The column keeps 0.4 and shows 40%: what is typed is in percent. */
  isShare?: boolean
  onRange?: (next: TableRangeBlock | null) => void
  clearLabel?: string
}

/**
 * How one column of the shared table is filtered: its values with how many rows
 * each has, or "More than" and "Less than". What is ticked holds at once, and
 * the menu it is in stays open. In a column that scrolls by itself.
 */
export function DataTableFilterPartBlock({ choices, ticked, label, color, onTick, all, range, isShare = false, onRange, clearLabel = 'Clear filter', asSheet, onDone }: TableFilterPartBlock & { asSheet: boolean; onDone: () => void }) {
  const [words, setWords] = useState('')
  const named = (value: string) => (value === '' ? '(Blanks)' : label(value))
  const visible = useMemo(() => {
    const find = words.trim().toLowerCase()
    return find ? (choices ?? []).filter(choice => named(choice.value).toLowerCase().includes(find)) : choices ?? []
  }, [choices, words]) // eslint-disable-line react-hooks/exhaustive-deps -- `named` follows `label`, given once per open
  /** What is ticked, by name. */
  const on = all?.on ? (choices ?? []).map(choice => choice.value) : ticked ?? []
  const found = visible.map(choice => choice.value)
  const isSearching = words.trim() !== ''
  const row = (key: string, name: string, count: number, checked: boolean, onChange: (next: boolean) => void, dot?: ReactNode, isQuiet = false) => (
    <label key={key} className="flex items-center gap-2.5 rounded-control px-2.5 py-1.5 text-body hover:bg-muted [@media(pointer:coarse)]:min-h-11">
      <CheckboxBlock checked={checked} onChange={onChange} ariaLabel={name} />
      {dot}
      <span className={cn('min-w-0 flex-1 truncate', isQuiet && 'text-muted-foreground')}>{name}</span>
      <span className="shrink-0 tabular-nums text-caption text-muted-foreground">{count.toLocaleString()}</span>
    </label>
  )
  const isFiltered = ticked !== null || range?.more !== undefined || range?.less !== undefined
  return (
    <>
      {onRange && <RangeFields range={range ?? {}} isShare={isShare} onRange={onRange} />}
      {choices && choices.length > TABLE_FILTER_NO_SEARCH_BLOCK && (
        <div className="px-1 pb-1"><SearchFieldBlock value={words} onChange={setWords} placeholder="Search" autoFocus={!asSheet} className="max-w-none" /></div>
      )}
      {choices && (
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {all && visible.length > 1 && (isSearching
            ? row('#found', `All ${found.length.toLocaleString()} found`, visible.reduce((sum, choice) => sum + choice.count, 0), found.every(value => on.includes(value)), next => onTick(next ? [...new Set([...on, ...found])] : on.filter(value => !found.includes(value))))
            : row('#all', 'All', all.count, all.on, all.onChange))}
          {visible.slice(0, LISTED).map(choice => row(
            choice.value, named(choice.value), choice.count, on.includes(choice.value),
            next => onTick(next ? [...on, choice.value] : on.filter(value => value !== choice.value)),
            color && <span aria-hidden className="h-2 w-2 shrink-0 rounded-full bg-muted-foreground/40" style={{ backgroundColor: color(choice.value) }} />,
            choice.value === '',
          ))}
          {visible.length > LISTED && <p className="px-2.5 py-1.5 text-label text-muted-foreground">{(visible.length - LISTED).toLocaleString()} more: search to see them.</p>}
          {visible.length === 0 && <p className="px-2.5 py-2 text-body text-muted-foreground">{choices.length ? 'Nothing matches.' : 'No values to filter by.'}</p>}
        </div>
      )}
      <button type="button" disabled={!isFiltered} onClick={() => { onTick(null); onRange?.(null); onDone() }} className={TABLE_MENU_ROW_CLASS_BLOCK}>{clearLabel}</button>
    </>
  )
}
