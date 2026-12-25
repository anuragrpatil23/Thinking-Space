import { drawnTableCellBlock } from '@/services/lego_blocks/units/tableCellDrawnBlock'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { ListFilter, ListTree, type LucideIcon } from 'lucide-react'
import type { TableCountsBlock } from '@/components/lego_blocks/hooks/units/useTableCountsBlock'
import { useTableBarRoomBlock } from '@/components/lego_blocks/hooks/units/useTableBarRoomBlock'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { ChipBlock } from '@/components/lego_blocks/units/ui/ChipBlock'
import ContextMenuBlock, { type ContextMenuEntryBlock } from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import { InputBlock } from '@/components/lego_blocks/units/ui/ControlsBlock'
import { DataTableViewsBlock as ViewChoices, type TableKeptViewsBlock } from '@/components/lego_blocks/units/ui/DataTableViewsBlock'
import { PopoverBlock } from '@/components/lego_blocks/units/ui/PopoverBlock'
import type { DataTableActionBlock, DataTableColumnBlock, DataTableViewsBlock } from '@/components/lego_blocks/units/ui/dataTableTypesBlock'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'
import { cn } from '@/lib/utils'

/** The round behind an icon stays clear of the card's line; what can be pressed is as large as ever. */
const ROUND = 'rounded-full border-2 border-transparent bg-clip-padding'
const TAB = 'rounded-t-panel bg-card px-2 pt-1 shadow-hairline'

/** One way to look at the rows, among the icons at the bar's end. */
export interface TableLookChoiceBlock { key: string; label: string; icon: LucideIcon }

/**
 * What stands over the shared table's card: two tabs that are part of it. The
 * left one says which rows: the page's one action, its own controls, its views and those the person kept. The right one
 * is how to see them: how many rows (or what the selected cells come to) and
 * how many columns, always together, then Filter, Group, Find, the looks (table, the page's
 * own, chart) and a menu; of all these only what the table has. Where it is
 * narrow, useTableBarRoomBlock says what gives way.
 */
export function DataTableToolsBlock({ count, find, onFind, isFinding, onFinding, columns, onColumns, isColumnsOpen, filters, onFilter, isFilterOpen, group, onGroup, isGroupOpen, looks, look, onLook, isBare, views, kept, counts, action, start, menu }: {
  count: ReactNode
  find: string
  onFind?: (words: string) => void
  /** The field is open. */
  isFinding: boolean
  onFinding: (isOpen: boolean) => void
  columns: { shown: number; all: number }
  onColumns?: (anchor: Element) => void
  isColumnsOpen: boolean
  /** How many columns are filtered. */
  filters: number
  onFilter?: (anchor: Element) => void
  isFilterOpen: boolean
  /** What the rows are divided by now. */
  group?: string
  onGroup?: (anchor: Element) => void
  isGroupOpen: boolean
  /** Left out where there is only the table. */
  looks?: TableLookChoiceBlock[]
  look: string
  onLook: (key: string) => void
  /** The table has no card for the tab to be part of. */
  isBare: boolean
  views?: Omit<DataTableViewsBlock, 'rowsOf'>
  kept: TableKeptViewsBlock
  counts: TableCountsBlock
  action?: DataTableActionBlock
  /** The page's own controls. */
  start?: ReactNode
  menu?: ContextMenuEntryBlock[]
}) {
  const hasTab = Boolean(onFind || onColumns || onFilter || onGroup || looks || menu)
  const hasLeft = Boolean(views || kept.kept.length > 0 || counts.values.length > 0 || action || start)
  const bar = useRef<HTMLDivElement>(null)
  useTableBarRoomBlock(bar, isFinding)
  const more = useRef<HTMLButtonElement>(null)
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const closeMenu = useCallback(() => setIsMenuOpen(false), [])
  const field = useRef<HTMLInputElement>(null)
  const from = useRef<Element | null>(null)
  useEffect(() => {
    if (!isFinding) return
    from.current = document.activeElement
    field.current?.focus()
  }, [isFinding])
  const close = () => {
    onFind?.('')
    onFinding(false)
    // Back to where the keyboard was: the table, or the icon.
    if (from.current instanceof HTMLElement) from.current.focus({ preventScroll: true })
  }
  return (
    <div data-table-tools="" data-not-text="" className="ltm-table-top text-body">
      <div ref={bar} className="ltm-table-tabs flex items-end gap-x-4">
      {hasLeft && (
        <div className={cn('ltm-table-left flex min-w-0 items-center gap-2', isBare ? 'pb-1' : cn(TAB, 'min-h-9 pb-1'))}>
          {action && (
            <Button size="sm" aria-label={action.label} onClick={action.onClick} onPointerEnter={action.onPointerEnter} className="ltm-table-action shrink-0">
              {action.icon && <action.icon />}
              <span className={cn(action.icon && 'ltm-table-action-word')}>{action.label}</span>
            </Button>
          )}
          {start && <div className="ltm-table-start flex min-w-0 flex-wrap items-center gap-1.5">{start}</div>}
          {(views || kept.kept.length > 0 || counts.values.length > 0) && <ViewChoices views={views} own={kept} counts={counts} />}
        </div>
      )}
      {hasTab && (
        <div data-finding={isFinding ? '' : undefined} className={cn('ltm-table-tab ml-auto flex min-w-0 max-w-full items-center gap-0.5 text-muted-foreground', isBare ? 'pb-1' : cn(TAB, hasLeft && 'min-h-9'))}>
          <span className="min-w-0 truncate pl-1.5 pr-0.5">{count}</span>
          {onColumns && (
            <ChipBlock clear menu aria-label="Columns" aria-haspopup="dialog" aria-expanded={isColumnsOpen} onClick={event => onColumns(event.currentTarget)} className="px-1.5 text-body">
              <span className="font-normal text-muted-foreground">
                <b className="font-semibold text-foreground">{columns.shown}</b>
                {columns.shown < columns.all && ` of ${columns.all}`}<span className="ltm-table-count-word"> columns</span>
              </span>
            </ChipBlock>
          )}
          {onFilter && (
            <ChipBlock clear aria-label={filters > 0 ? `Filter, ${filters} on` : 'Filter'} title="Filter" aria-haspopup="dialog" aria-expanded={isFilterOpen} onClick={event => onFilter(event.currentTarget)} className="ltm-table-tool px-2 text-body">
              <span className="flex items-center gap-1 font-normal text-muted-foreground">
                <ListFilter aria-hidden className="ltm-table-tool-icon h-4 w-4" />
                <span className="ltm-table-tool-word">Filter</span>
                {filters > 0 && <b className="font-semibold text-foreground">{filters}</b>}
              </span>
            </ChipBlock>
          )}
          {onGroup && (
            <ChipBlock clear aria-label={group ? `Group: ${group}` : 'Group'} title={group ? `Group: ${group}` : 'Group'} aria-haspopup="menu" aria-expanded={isGroupOpen} onClick={event => onGroup(event.currentTarget)} className="ltm-table-tool px-2 text-body">
              <span className="flex items-center gap-1 font-normal text-muted-foreground">
                <ListTree aria-hidden className="ltm-table-tool-icon h-4 w-4" />
                <span className="ltm-table-tool-word flex max-w-56 gap-1">Group{group && <>: <b className="min-w-0 truncate font-semibold text-foreground">{group}</b></>}</span>
              </span>
            </ChipBlock>
          )}
          {onFind && (
            <IconButtonBlock
              icon={APP_ICONS.search}
              label="Find in the table"
              aria-expanded={isFinding}
              // The field keeps the focus, so that leaving it does not close what this press closes.
              onMouseDown={event => event.preventDefault()}
              onClick={() => (isFinding ? close() : onFinding(true))}
              className={ROUND}
            />
          )}
          {onFind && isFinding && (
            <InputBlock
              ref={field}
              bare
              type="search"
              value={find}
              placeholder="Find in the table"
              aria-label="Find"
              onChange={event => onFind(event.target.value)}
              onBlur={() => { if (find.trim() === '') { onFind(''); onFinding(false) } }}
              onKeyDown={(event) => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close() } }}
              className="ltm-table-find min-w-[60px] px-1.5 text-body"
            />
          )}
          {looks && (
            <>
              {(onFind || onColumns || onFilter || onGroup) && <span aria-hidden className="ltm-table-side mx-1.5 h-4 w-px shrink-0 bg-border" />}
              <span role="group" aria-label="Show as" className="ltm-table-side flex shrink-0 gap-0.5">
                {looks.map(({ key, label, icon }) => (
                  <IconButtonBlock key={key} icon={icon} label={label} aria-pressed={key === look} onClick={() => onLook(key)} className={cn(ROUND, 'aria-pressed:bg-foreground/[0.06] aria-pressed:text-foreground')} />
                ))}
              </span>
            </>
          )}
          {menu && (
            <IconButtonBlock ref={more} icon={APP_ICONS.more} label="More" aria-haspopup="menu" aria-expanded={isMenuOpen} onClick={() => setIsMenuOpen(now => !now)} className={ROUND} />
          )}
          {menu && isMenuOpen && <ContextMenuBlock entries={menu} position={more} align="end" onClose={closeMenu} />}
        </div>
      )}
      </div>
    </div>
  )
}

/** Space on a row: all its columns, the hidden ones too, without leaving the table. */
export function DataTableLookBlock<T>({ row, columns, nameOf, anchor, onOpen, onClose }: {
  row: T
  columns: Array<DataTableColumnBlock<T>>
  nameOf: (column: DataTableColumnBlock<T>) => string
  anchor: Element
  onOpen?: () => void
  onClose: () => void
}) {
  const drawn = (column: DataTableColumnBlock<T>): ReactNode => {
    const value = drawnTableCellBlock(column, row, { depth: 0, folds: false, open: true, position: 1, grouped: false })
    return value === null || value === undefined || value === '' ? '—' : value
  }
  return (
    <PopoverBlock anchor={anchor} onClose={onClose} label="Quick look" width={Math.min(400, window.innerWidth - 24)} align="center" focusIn="never" maxHeight={() => Math.min(520, window.innerHeight * 0.7)} className="rounded-panel p-4">
      <div className="mb-3 flex items-start gap-3">
        <div className="min-w-0 flex-1 text-title font-semibold">{drawn(columns[0])}</div>
        {onOpen && <Button variant="outline" size="sm" onClick={onOpen}>Open</Button>}
      </div>
      <dl className="grid grid-cols-[120px_minmax(0,1fr)] gap-x-3 gap-y-2 text-body">
        {columns.slice(1).map(column => (
          <div key={column.key} className="contents">
            <dt className="text-muted-foreground">{nameOf(column)}</dt>
            <dd className="min-w-0 break-words">{drawn(column)}</dd>
          </div>
        ))}
      </dl>
    </PopoverBlock>
  )
}
