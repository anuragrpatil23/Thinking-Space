import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { ChartNoAxesColumn, Rows3 } from 'lucide-react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { ChipBlock } from '@/components/lego_blocks/units/ui/ChipBlock'
import ContextMenuBlock, { type ContextMenuEntryBlock } from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import { InputBlock } from '@/components/lego_blocks/units/ui/ControlsBlock'
import { PopoverBlock } from '@/components/lego_blocks/units/ui/PopoverBlock'
import type { DataTableActionBlock, DataTableColumnBlock, DataTableViewsBlock } from '@/components/lego_blocks/units/ui/dataTableTypesBlock'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'
import { WorkspaceSegmentedBlock } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import { cn } from '@/lib/utils'

export interface TableFilterSaidBlock { key: string; name: string; words: string }

/** The round behind an icon stays clear of the card's line; what can be pressed is as large as ever. */
const ROUND = 'rounded-full border-2 border-transparent bg-clip-padding'
const TAB = 'rounded-t-panel bg-card px-2 pt-1 shadow-hairline'

/**
 * What stands over the shared table's card: what it is filtered by, and two
 * tabs that are part of the card. The left one says which rows: the page's
 * views and its action. The right one is how to see them: how many rows (or
 * what the selected cells come to), the columns, Find, the switch between table
 * and chart, and a menu; of all these only what the table has.
 */
export function DataTableToolsBlock({ count, find, onFind, isFinding, onFinding, columns, onColumns, isColumnsOpen, filters, onClear, onClearAll, isChart, onSide, isBare, views, action, menu }: {
  /** `null` where the views say it. */
  count: ReactNode
  find: string
  onFind?: (words: string) => void
  /** The field is open. */
  isFinding: boolean
  onFinding: (isOpen: boolean) => void
  columns: { shown: number; all: number }
  onColumns?: (anchor: Element) => void
  isColumnsOpen: boolean
  filters: TableFilterSaidBlock[]
  onClear: (key: string) => void
  onClearAll: () => void
  isChart: boolean
  /** Turns the card to its table or its chart. */
  onSide?: (side: 'table' | 'chart') => void
  /** The table has no card for the tab to be part of. */
  isBare: boolean
  views?: DataTableViewsBlock
  action?: DataTableActionBlock
  menu?: ContextMenuEntryBlock[]
}) {
  const hasTab = Boolean(onFind || onColumns || onSide || menu)
  const hasLeft = Boolean(views || action)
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
  const side = (value: 'table' | 'chart', label: string, icon: typeof Rows3) => (
    <IconButtonBlock
      icon={icon}
      label={label}
      aria-pressed={isChart === (value === 'chart')}
      onClick={() => onSide?.(value)}
      className={cn(ROUND, 'aria-pressed:bg-foreground/[0.06] aria-pressed:text-foreground')}
    />
  )
  const filtersSaid = filters.length > 0 && (
    <div className="flex min-w-0 flex-1 basis-40 flex-wrap items-center gap-2 pb-2">
      {filters.map(filter => (
        <ChipBlock key={filter.key} on size="sm" onRemove={() => onClear(filter.key)} removeLabel={`Clear the filter on ${filter.name}`}>
          {filter.name}: {filter.words}
        </ChipBlock>
      ))}
      <Button variant="link" size="sm" onClick={onClearAll}>Clear all</Button>
      {!hasTab && <span className="ml-auto text-muted-foreground">{count}</span>}
    </div>
  )
  return (
    <div data-table-tools="" data-not-text="" className="ltm-table-top text-body">
      {hasLeft && filtersSaid}
      <div className={cn('ltm-table-tabs flex items-end gap-x-4', !hasLeft && 'flex-wrap')}>
      {!hasLeft && filtersSaid}
      {hasLeft && (
        <div className={cn('ltm-table-left flex min-w-0 items-center gap-2', isBare ? 'pb-1' : cn(TAB, 'min-h-9 pb-1'))}>
          {views && (
            <span className="ltm-table-views min-w-0 overflow-x-auto rounded-[7px]">
              <WorkspaceSegmentedBlock ariaLabel={views.label} value={views.value} onChange={value => views.onChange(value)} options={views.options} />
            </span>
          )}
          {action && (
            <Button variant="outline" size="sm" aria-label={action.label} onClick={action.onClick} onPointerEnter={action.onPointerEnter} className="ltm-table-action">
              {action.icon && <action.icon className="ltm-table-action-icon" />}
              <span className={cn(action.icon && 'ltm-table-action-word')}>{action.label}</span>
            </Button>
          )}
        </div>
      )}
      {hasTab && (
        <div data-finding={isFinding ? '' : undefined} className={cn('ltm-table-tab ml-auto flex shrink-[1000] max-w-[calc(100%-1rem)] items-center gap-0.5 text-muted-foreground', isBare ? 'pb-1' : TAB)}>
          <span className="min-w-0 truncate px-1.5 has-[.ltm-table-rows:empty]:px-0">{count}</span>
          {onColumns && (
            <ChipBlock clear menu aria-label="Columns" aria-haspopup="dialog" aria-expanded={isColumnsOpen} onClick={event => onColumns(event.currentTarget)} className="px-2 text-body">
              <span className="font-normal text-muted-foreground">
                <b className="font-semibold text-foreground">{columns.shown}</b>
                <span className="ltm-table-columns-word">{columns.shown < columns.all && ` of ${columns.all}`} columns</span>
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
          {onSide && (
            <>
              {(onFind || onColumns) && <span aria-hidden className="ltm-table-side mx-1.5 h-4 w-px shrink-0 bg-border" />}
              <span role="group" aria-label="Show as" className="ltm-table-side flex gap-0.5">
                {side('table', 'Table', Rows3)}
                {side('chart', 'Chart', ChartNoAxesColumn)}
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
    const value = column.cell ? column.cell(row, { depth: 0, folds: false, open: true, position: 1, grouped: false }) : (row as Record<string, ReactNode>)[column.key]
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
