import { drawnTableCellBlock } from '@/services/lego_blocks/units/tableCellDrawnBlock'
import { Fragment, useCallback, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import type { TableCountsBlock } from '@/components/lego_blocks/hooks/units/useTableCountsBlock'
import { useTableBarRoomBlock } from '@/components/lego_blocks/hooks/units/useTableBarRoomBlock'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { ChipBlock } from '@/components/lego_blocks/units/ui/ChipBlock'
import ContextMenuBlock, { type ContextMenuEntryBlock } from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import { DataTableNarrowBlock, TABLE_BAR_ROUND_BLOCK, type TableNarrowBlock } from '@/components/lego_blocks/units/ui/DataTableNarrowBlock'
import { DataTableViewsBlock as ViewChoices, type TableKeptViewsBlock } from '@/components/lego_blocks/units/ui/DataTableViewsBlock'
import { MadeOfFigureBlock } from '@/components/lego_blocks/units/ui/MadeOfCardBlock'
import { PopoverBlock } from '@/components/lego_blocks/units/ui/PopoverBlock'
import type { DataTableActionBlock, DataTableColumnBlock, DataTableViewsBlock } from '@/components/lego_blocks/units/ui/dataTableTypesBlock'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'
import { CARD_TAB_CLASS_BLOCK } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import { cn } from '@/lib/utils'

const TAB = `${CARD_TAB_CLASS_BLOCK} px-2 pt-1`

/** One way to look at the rows, among the icons at the bar's end. */
export interface TableLookChoiceBlock { key: string; label: string; icon: LucideIcon }

/**
 * What stands over the shared table's card, in three pieces that are part of it. Left, which rows: the page's one
 * action, its own controls, its views and those the person kept, then Filter, Group and Find. In the middle what the
 * tab brings of its own (`extras`), if anything. Right, how they are shown: how many rows (or what the selected cells
 * come to) and how many columns, always together, the looks (table, the page's own, chart) and a menu. Of all these
 * only what the table has. A phone has Filter and Find at the right, beside the count. Where it is narrow,
 * useTableBarRoomBlock says what gives way.
 */
export function DataTableToolsBlock({ count, find, onFind, isFinding, onFinding, columns, onColumns, isColumnsOpen, filters, onFilter, isFilterOpen, group, onGroup, isGroupOpen, looks, look, onLook, isBare, views, kept, counts, action, start, middle, fills, isPhone, menu }: TableNarrowBlock & {
  count: ReactNode
  columns: { shown: number; all: number }
  onColumns?: (anchor: Element) => void
  isColumnsOpen: boolean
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
  /** What belongs to the table and opens over it (DataTableExtrasBlock): its tabs, and the card the open one stands on. */
  middle?: { tabs: ReactNode; card: ReactNode; isOpen: boolean; toneClass: string | false; onKeyDown: (event: KeyboardEvent) => void }
  /** The table fills the height it has: an open card takes its share of it. */
  fills: boolean
  /** The middle has a line of its own there, whatever the room. */
  isPhone: boolean
  menu?: ContextMenuEntryBlock[]
}) {
  const hasTab = Boolean(onFind || onColumns || onFilter || onGroup || looks || menu)
  const hasStart = Boolean(views || kept.kept.length > 0 || counts.values.length > 0 || action || start)
  const narrows = !isPhone && Boolean(onFind || onFilter || onGroup)
  const hasLeft = hasStart || narrows
  const bar = useRef<HTMLDivElement>(null)
  useTableBarRoomBlock(bar, isFinding, isPhone)
  const more = useRef<HTMLButtonElement>(null)
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const closeMenu = useCallback(() => setIsMenuOpen(false), [])
  const narrow = { find, onFind, isFinding, onFinding, filters, onFilter, isFilterOpen, group, onGroup, isGroupOpen }
  const left = hasLeft && (
        <div data-finding={narrows && isFinding ? '' : undefined} className={cn('ltm-table-left flex min-w-0 items-center gap-2', isBare ? 'pb-1' : cn(TAB, 'min-h-9', !narrows && 'pb-1'))}>
          {action && (
            <Button size="sm" aria-label={action.label} onClick={action.onClick} onPointerEnter={action.onPointerEnter} className="ltm-table-action shrink-0">
              {action.icon && <action.icon />}
              <span className={cn(action.icon && 'ltm-table-action-word')}>{action.label}</span>
            </Button>
          )}
          {start && <div className="ltm-table-start flex min-w-0 flex-wrap items-center gap-1.5">{start}</div>}
          {(views || kept.kept.length > 0 || counts.values.length > 0) && <ViewChoices views={views} own={kept} counts={counts} />}
          {narrows && (
            <div className="ltm-table-narrows flex min-w-0 shrink-0 items-center gap-0.5 text-muted-foreground">
              {hasStart && <span aria-hidden className="ltm-table-tool mr-1 h-4 w-px shrink-0 bg-border" />}
              <DataTableNarrowBlock {...narrow} />
            </div>
          )}
        </div>
  )
  const extra = middle && (
        <div onKeyDown={middle.onKeyDown} className={cn('ltm-table-middle mx-auto flex min-w-0 min-h-9 items-center gap-0.5', isBare ? 'pb-1' : cn(TAB, middle.toneClass, !hasTab && 'ltm-table-middle-last'))}>{middle.tabs}</div>
  )
  const right = hasTab && (
        <div data-finding={isPhone && isFinding ? '' : undefined} className={cn('ltm-table-tab flex min-w-0 max-w-full items-center gap-0.5 text-muted-foreground', !middle && 'ml-auto', isBare ? 'pb-1' : cn(TAB, (hasLeft || middle) && 'min-h-9'))}>
          <span className="min-w-0 truncate pl-1.5 pr-0.5">{count}</span>
          {onColumns && (
            <ChipBlock clear menu aria-label="Columns" aria-haspopup="dialog" aria-expanded={isColumnsOpen} onClick={event => onColumns(event.currentTarget)} className="px-1.5 text-body">
              <span className="font-normal text-muted-foreground">
                <b className="font-semibold text-foreground">{columns.shown}</b>
                {columns.shown < columns.all && ` of ${columns.all}`}<span className="ltm-table-count-word"> columns</span>
              </span>
            </ChipBlock>
          )}
          {isPhone && <DataTableNarrowBlock {...narrow} />}
          {looks && (
            <>
              {(onFind || onColumns || onFilter || onGroup) && <span aria-hidden className="ltm-table-side mx-1.5 h-4 w-px shrink-0 bg-border" />}
              <span role="group" aria-label="Show as" className="ltm-table-side flex shrink-0 gap-0.5">
                {looks.map(({ key, label, icon }) => (
                  <IconButtonBlock key={key} icon={icon} label={label} aria-pressed={key === look} onClick={() => onLook(key)} className={cn(TABLE_BAR_ROUND_BLOCK, 'aria-pressed:bg-foreground/[0.06] aria-pressed:text-foreground')} />
                ))}
              </span>
            </>
          )}
          {menu && (
            <IconButtonBlock ref={more} icon={APP_ICONS.more} label="More" aria-haspopup="menu" aria-expanded={isMenuOpen} onClick={() => setIsMenuOpen(now => !now)} className={TABLE_BAR_ROUND_BLOCK} />
          )}
          {menu && isMenuOpen && <ContextMenuBlock entries={menu} position={more} align="end" onClose={closeMenu} />}
        </div>
  )
  // The keyboard goes through them as they are seen: an open one comes first, then the table's own.
  const parts = { left, extra, card: middle?.card, right }
  const order = middle?.isOpen ? ['extra', 'card', 'left', 'right'] as const : ['left', 'extra', 'right', 'card'] as const
  return (
    <div data-table-tools="" data-not-text="" className={cn('ltm-table-top text-body', fills && middle?.isOpen && 'flex max-h-[60%] min-h-0 flex-col')}>
      <div ref={bar} data-open={middle?.isOpen ? '' : undefined} className={cn('ltm-table-tabs flex items-end gap-x-4', fills && 'min-h-0')}>
        {order.map(part => <Fragment key={part}>{parts[part]}</Fragment>)}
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
    if (value === null || value === undefined || value === '') return '—'
    const madeOf = column.madeOf?.(row)
    return madeOf ? <MadeOfFigureBlock madeOf={madeOf}>{value}</MadeOfFigureBlock> : value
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
