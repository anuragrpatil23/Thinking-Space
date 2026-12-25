import type { ReactNode } from 'react'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ChartColumn, Columns3, EyeOff, Hash, ListRestart, Minus, Pin, PinOff, Plus, type LucideIcon } from 'lucide-react'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { CheckboxBlock } from '@/components/lego_blocks/units/ui/FieldsBlock'
import { DataTableFilterPartBlock, TABLE_FILTER_NO_SEARCH_BLOCK, TABLE_MENU_ROW_CLASS_BLOCK, type TableFilterPartBlock } from '@/components/lego_blocks/units/ui/DataTableFilterPartBlock'
import { PopoverBlock } from '@/components/lego_blocks/units/ui/PopoverBlock'
import type { TableColumnKindBlock } from '@/services/lego_blocks/units/tableValuesBlock'
import { cn } from '@/lib/utils'

const SORT_WORDS: Record<TableColumnKindBlock, [string, string]> = {
  text: ['A to Z', 'Z to A'],
  number: ['Smallest first', 'Largest first'],
  date: ['Oldest first', 'Newest first'],
}
export const tableSortWordsBlock = (kind: TableColumnKindBlock, direction: 'asc' | 'desc') => SORT_WORDS[kind][direction === 'asc' ? 0 : 1]

const ROW = TABLE_MENU_ROW_CLASS_BLOCK
const Part = ({ title, children }: { title?: string; children: ReactNode }) => (
  <div className="shrink-0 border-b border-border/70 py-1 last:border-b-0">
    {title && <p className="px-2.5 pb-0.5 pt-1 text-caption font-semibold text-muted-foreground">{title}</p>}
    {children}
  </div>
)
const Item = ({ icon: Icon, onClick, children }: { icon: LucideIcon; onClick?: () => void; children: ReactNode }) => (
  <button type="button" disabled={!onClick} onClick={onClick} className={ROW}><Icon aria-hidden className="h-4 w-4 text-muted-foreground" />{children}</button>
)

/** At its end the button stays, off: the keyboard keeps its place. */
const Step = ({ name, icon: Icon, act }: TableColumnStepBlock) => (
  <Button square size="sm" aria-label={name} title={name} aria-disabled={!act} onClick={act} className="aria-disabled:opacity-40"><Icon /></Button>
)
/** One step back or on; the menu stays open, and what came of it is said. */
const Steps = ({ label, value, less, more }: { label: string; value: string; less: TableColumnStepBlock; more: TableColumnStepBlock }) => (
  <div role="group" aria-label={label} className="flex items-center py-0.5 pl-2.5 pr-1 text-body">
    <span className="mr-auto pr-4">{label}</span>
    <Step {...less} />
    <span role="status" className="min-w-[52px] text-center tabular-nums text-muted-foreground">{value}</span>
    <Step {...more} />
  </div>
)
interface TableColumnStepBlock { name: string; icon: LucideIcon; act?: () => void }

/** Where a column stands and how wide it is, for whoever does not drag. */
export interface TableColumnPlaceBlock {
  at: number
  of: number
  toLeft?: () => void
  toRight?: () => void
  width: number
  narrower?: () => void
  wider: () => void
}

/** Whether the person keeps a column in view; without `toggle` there is no room for one more. */
export interface TableColumnPinBlock { isOn: boolean; toggle?: () => void }

/**
 * What a heading's arrow opens: sort, filter, move, widen, hide. A filter lists the
 * column's values with how many rows each has; ticking some shows only those,
 * at once, and the menu stays open. Numbers get "More than" and "Less than".
 * Under the heading on a computer, a sheet from the bottom on a phone.
 * DataTableBlock opens it; nothing else should.
 */
export default function DataTableHeadingMenuBlock({
  title, kind, anchor, filter, direction, onSort, onChart, counts, place, pin, onHide, onColumns, onClose, asSheet,
}: {
  title: string
  kind: TableColumnKindBlock
  /** The heading it hangs under. */
  anchor: Element
  /** How it is filtered; left out for a column that cannot be. */
  filter?: TableFilterPartBlock
  /** How this column is sorted now. */
  direction: 'asc' | 'desc' | null
  /** `null` goes back to the order the rows came in. */
  onSort?: (direction: 'asc' | 'desc' | null) => void
  onChart?: () => void
  /** Its values stand over the table, each with how many rows it has. */
  counts?: { isOn: boolean; toggle: () => void }
  /** Left out where the columns stay as the page has them. */
  place?: TableColumnPlaceBlock
  pin?: TableColumnPinBlock
  onHide?: () => void
  /** Opens the list of columns in place of this menu. */
  onColumns?: () => void
  onClose: () => void
  asSheet: boolean
}) {
  const then = (act: () => void) => () => { act(); onClose() }

  return (
    <PopoverBlock
      anchor={anchor}
      onClose={onClose}
      label={`${title}: sort and filter`}
      width={272}
      maxHeight={() => Math.min(540, window.innerHeight * 0.8)}
      scroll={false}
      asSheet={asSheet}
      // Its list of values gives way first; in a low window the menu scrolls as a whole.
      className={cn('overflow-y-auto overscroll-contain px-1.5 py-0.5', asSheet ? 'rounded-t-panel' : 'rounded-control')}
    >
      {onSort && (
        <Part title="Sort">
          <Item icon={ArrowUp} onClick={then(() => onSort('asc'))}>{tableSortWordsBlock(kind, 'asc')}</Item>
          <Item icon={ArrowDown} onClick={then(() => onSort('desc'))}>{tableSortWordsBlock(kind, 'desc')}</Item>
          {direction !== null && <Item icon={ListRestart} onClick={then(() => onSort(null))}>Original order</Item>}
        </Part>
      )}
      {filter && (
        <div className={cn('flex flex-col border-b border-border/70 py-1 last:border-b-0', filter.choices && filter.choices.length > TABLE_FILTER_NO_SEARCH_BLOCK ? 'min-h-[220px] flex-1' : 'shrink-0')}>
          <p className="px-2.5 pb-0.5 pt-1 text-caption font-semibold text-muted-foreground">Filter</p>
          <DataTableFilterPartBlock {...filter} asSheet={asSheet} onDone={onClose} />
        </div>
      )}
      {place && (
        <Part>
          {(place.toLeft || place.toRight) && <Steps label="Move column" value={`${place.at} of ${place.of}`} less={{ name: 'Move left', icon: ArrowLeft, act: place.toLeft }} more={{ name: 'Move right', icon: ArrowRight, act: place.toRight }} />}
          <Steps label="Width" value={String(place.width)} less={{ name: 'Narrower', icon: Minus, act: place.narrower }} more={{ name: 'Wider', icon: Plus, act: place.wider }} />
        </Part>
      )}
      {(pin || onHide || onColumns || onChart || counts) && (
        <Part>
          {onChart && <Item icon={ChartColumn} onClick={then(onChart)}>Chart this column</Item>}
          {counts && <Item icon={Hash} onClick={then(counts.toggle)}>{counts.isOn ? 'Hide counts' : 'Show counts'}</Item>}
          {pin && <Item icon={pin.isOn ? PinOff : Pin} onClick={pin.toggle && then(pin.toggle)}>{pin.isOn ? 'Let it scroll' : pin.toggle ? 'Keep in view' : 'Keep in view: no room left'}</Item>}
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
