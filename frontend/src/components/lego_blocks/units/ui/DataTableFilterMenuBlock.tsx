import { useEffect, useRef, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight } from 'lucide-react'
import { DataTableFilterPartBlock, TABLE_MENU_ROW_CLASS_BLOCK, type TableFilterPartBlock } from '@/components/lego_blocks/units/ui/DataTableFilterPartBlock'
import { tableSortWordsBlock } from '@/components/lego_blocks/units/ui/DataTableHeadingMenuBlock'
import { MenuTickBlock, type ContextMenuEntryBlock } from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import { PopoverBlock } from '@/components/lego_blocks/units/ui/PopoverBlock'
import type { TableSortBlock } from '@/services/lego_blocks/units/dataTableRowsBlock'
import type { TableColumnKindBlock } from '@/services/lego_blocks/units/tableValuesBlock'
import { cn } from '@/lib/utils'

/** The page of the menu that sorts, among those of the columns. */
export const TABLE_SORT_PAGE_BLOCK = '#sort'
const GROUP_PAGE = '#group'

const Title = ({ children }: { children: ReactNode }) => <p className="px-2.5 pb-0.5 pt-1.5 text-caption font-semibold text-muted-foreground">{children}</p>

/** How the table is sorted, on a phone, whose cards have no headings to press. */
export interface TableSortChoiceBlock { key: string; name: string; kind: TableColumnKindBlock; first: 'asc' | 'desc' }

/**
 * What "Filter" on the bar opens: every column that can be filtered, with what
 * it is filtered by now; a press goes on to its values, in the same place. On a
 * phone it is a sheet from the bottom, and has the sort and the groups too.
 */
export function DataTableFilterMenuBlock({ anchor, columns, page, onPage, part, sorts, sort, onSort, groups, group, onClose, asSheet }: {
  anchor: Element
  /** In the person's order. `said` is what it is filtered by. */
  columns: Array<{ key: string; name: string; said?: string }>
  /** The column whose values are shown, `TABLE_SORT_PAGE_BLOCK`, or none. */
  page: string
  onPage: (key: string) => void
  part?: TableFilterPartBlock
  sorts?: TableSortChoiceBlock[]
  sort: TableSortBlock | null
  onSort: (sort: TableSortBlock | null) => void
  /** What it can be divided by, and is now; on a phone, where Group has no place of its own. */
  groups?: ContextMenuEntryBlock[]
  group?: string
  onClose: () => void
  asSheet: boolean
}) {
  const list = useRef<HTMLDivElement>(null)
  // Back on the list, the keyboard is on the column it came from.
  const was = useRef(page)
  useEffect(() => {
    const from = was.current
    was.current = page
    if (page === '' && from !== '') [...list.current?.querySelectorAll<HTMLElement>('[data-page]') ?? []].find(row => row.dataset.page === from)?.focus({ preventScroll: true })
  }, [page])
  const open = columns.find(column => column.key === page)
  const sorted = sorts?.find(one => one.key === sort?.key)
  const row = (key: string, name: string, said?: string) => (
    <button key={key} type="button" data-page={key} onClick={() => onPage(key)} className={TABLE_MENU_ROW_CLASS_BLOCK}>
      <span className="shrink-0">{name}</span>
      <span className="ml-auto min-w-0 truncate pl-3 text-muted-foreground">{said}</span>
      <ChevronRight aria-hidden className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
    </button>
  )
  const back = (name: string) => (
    <button type="button" onClick={() => onPage('')} aria-label={`${name}: back to all columns`} className={cn(TABLE_MENU_ROW_CLASS_BLOCK, 'font-semibold')}>
      <ChevronLeft aria-hidden className="h-4 w-4 text-muted-foreground" />{name}
    </button>
  )
  return (
    <PopoverBlock
      anchor={anchor}
      onClose={onClose}
      label={open ? `Filter by ${open.name}` : 'Filter'}
      width={272}
      maxHeight={() => Math.min(480, window.innerHeight * 0.8)}
      scroll={false}
      asSheet={asSheet}
      className={cn('p-1.5', asSheet ? 'rounded-t-panel' : 'rounded-control')}
    >
      {open && part ? (
        <div key={open.key} className="flex min-h-0 flex-1 flex-col">
          {back(open.name)}
          <DataTableFilterPartBlock {...part} asSheet={asSheet} onDone={() => onPage('')} />
        </div>
      ) : page === TABLE_SORT_PAGE_BLOCK && sorts ? (
        <div className="flex min-h-0 flex-1 flex-col">
          {back('Sort by')}
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            {sorts.map(({ key, name, kind, first }) => {
              const now = sort?.key === key ? sort.direction : null
              const Arrow = now === 'asc' ? ArrowUp : ArrowDown
              return (
                <button key={key} type="button" aria-pressed={now !== null} onClick={() => onSort({ key, direction: now === null ? first : now === 'asc' ? 'desc' : 'asc' })} className={cn(TABLE_MENU_ROW_CLASS_BLOCK, now && 'font-medium')}>
                  <span className="min-w-0 truncate">{name}</span>
                  {now && <span className="ml-auto flex shrink-0 items-center gap-1 pl-3 font-normal text-muted-foreground">{tableSortWordsBlock(kind, now)}<Arrow aria-hidden className="h-3.5 w-3.5" /></span>}
                </button>
              )
            })}
          </div>
          <button type="button" disabled={!sort} onClick={() => { onSort(null); onPage('') }} className={TABLE_MENU_ROW_CLASS_BLOCK}>Original order</button>
        </div>
      ) : page === GROUP_PAGE && groups ? (
        <div className="flex min-h-0 flex-1 flex-col">
          {back('Group by')}
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            {groups.map(entry => (!('onClick' in entry) ? <hr key={entry.key} className="mx-2.5 my-1 border-border/70" /> : (
              <button key={entry.key} type="button" aria-pressed={entry.checked} onClick={() => { entry.onClick(); onClose() }} className={TABLE_MENU_ROW_CLASS_BLOCK}><MenuTickBlock on={entry.checked} />{entry.label}</button>
            )))}
          </div>
        </div>
      ) : (
        <div ref={list} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {sorts && sorts.length > 0 && row(TABLE_SORT_PAGE_BLOCK, 'Sort by', sorted?.name)}
          {groups && row(GROUP_PAGE, 'Group by', group)}
          {columns.length > 0 && <Title>Filter by</Title>}
          {columns.map(column => row(column.key, column.name, column.said))}
        </div>
      )}
    </PopoverBlock>
  )
}
