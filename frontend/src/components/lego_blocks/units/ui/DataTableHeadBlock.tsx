import { useState, type MutableRefObject, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronDown, Filter } from 'lucide-react'
import { tablePinStyleBlock } from '@/components/lego_blocks/units/ui/DataTableRowBlock'
import type { DataTableColumnBlock } from '@/components/lego_blocks/units/ui/dataTableTypesBlock'
import type { TableSortBlock } from '@/services/lego_blocks/units/dataTableRowsBlock'
import { TABLE_COLUMN_MIN_WIDTH_BLOCK } from '@/services/lego_blocks/units/tableLayoutBlock'
import { cn } from '@/lib/utils'

/** The words that sort. A real button's words cannot be selected with the mouse, so in a text they are a span that acts as one. */
function SortWords({ inText, onSort, className, children }: { inText: boolean; onSort: () => void; className: string; children: ReactNode }) {
  if (!inText) return <button type="button" onClick={onSort} className={className}>{children}</button>
  return (
    <span
      role="button"
      tabIndex={0}
      // The click that ends a selection of words is not a click on the heading.
      onClick={() => { if (window.getSelection()?.isCollapsed !== false) onSort() }}
      onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSort() } }}
      className={cn('select-text', className)}
    >
      {children}
    </span>
  )
}

/**
 * The shared table's headings. The words sort; the arrow beside them, always
 * there, opens the column's menu and turns into a solid filter sign while a
 * filter is on; a drag moves the column and its right edge widens it (the menu
 * does both by keyboard). A screen reader says a heading at every cell, so it
 * has the column's name alone, without what its arrow opens.
 */
export function DataTableHeadBlock<T>({
  columns, nameOf, cells, sort, sortable, filteredKeys, menuKey, hasMenu, onSort, onMenu, movesFrom, onMove, onWiden,
  pins, padX, isTinted, isSticky, isSqueezed, isHidden, inText, hasActions,
}: {
  columns: Array<DataTableColumnBlock<T>>
  nameOf: (column: DataTableColumnBlock<T>) => string
  /** The heading cells, for measuring. */
  cells: MutableRefObject<Array<HTMLTableCellElement | null>>
  sort: TableSortBlock | null
  sortable: boolean
  filteredKeys: ReadonlySet<string>
  /** The column whose menu is open. */
  menuKey: string | null
  hasMenu: (column: DataTableColumnBlock<T>) => boolean
  onSort: (column: DataTableColumnBlock<T>) => void
  onMenu: (column: DataTableColumnBlock<T>, anchor: Element) => void
  /** The first column that can be moved; past the last one when none can. */
  movesFrom: number
  onMove: (key: string, before: string | null) => void
  /** Starts a widening; it gives back what moves the edge, and what ends it. `null`: as wide as it was made. */
  onWiden?: (index: number) => { to: (width: number) => void; end: () => void }
  pins: number
  padX: string
  isTinted: boolean
  isSticky: boolean
  isSqueezed: boolean
  /** There for a screen reader only. */
  isHidden: boolean
  /** The headings are words of a text that is read, and can be selected as such. */
  inText: boolean
  hasActions: boolean
}) {
  const [moving, setMoving] = useState<{ key: string; before: string | null } | null>(null)

  const startMove = (event: ReactPointerEvent<HTMLElement>, index: number) => {
    if (event.button !== 0 || event.pointerType === 'touch' || index < movesFrom || (event.target as Element).closest('[data-table-more], [data-table-edge]')) return
    const from = event.clientX
    const key = columns[index].key
    let before: string | null | undefined
    const onPointerMove = (move: PointerEvent) => {
      if (before === undefined && Math.abs(move.clientX - from) < 6) return
      const over = columns.findIndex((_, at) => {
        const seen = at >= movesFrom ? cells.current[at]?.getBoundingClientRect() : undefined
        return seen !== undefined && move.clientX < seen.left + seen.width / 2
      })
      before = over < 0 ? null : columns[over].key
      setMoving(now => (now?.before === before && now?.key === key ? now : { key, before: before ?? null }))
    }
    const onUp = () => {
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      setMoving(null)
      if (before === undefined) return
      // The click that ends a move is not a click that sorts.
      const swallow = (click: MouseEvent) => { click.stopPropagation(); click.preventDefault() }
      window.addEventListener('click', swallow, { capture: true, once: true })
      window.setTimeout(() => window.removeEventListener('click', swallow, true), 0)
      if (before !== key && columns[index + 1]?.key !== before) onMove(key, before)
    }
    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }

  const startWiden = (event: ReactPointerEvent<HTMLElement>, index: number) => {
    const cell = cells.current[index]
    if (!onWiden || !cell || event.button !== 0) return
    event.preventDefault()
    event.stopPropagation()
    const edge = event.currentTarget
    const from = event.clientX
    const width = cell.offsetWidth
    // On a zoomed surface the pointer goes further than the table's own pixels.
    const scale = cell.getBoundingClientRect().width / width || 1
    const widening = onWiden(index)
    edge.dataset.pulled = ''
    const onPointerMove = (move: PointerEvent) => widening.to(Math.max(TABLE_COLUMN_MIN_WIDTH_BLOCK, Math.round(width + (move.clientX - from) / scale)))
    const onUp = () => {
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      delete edge.dataset.pulled
      widening.end()
    }
    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }

  return (
    <thead className={isHidden ? 'sr-only' : undefined}>
      <tr>
        {columns.map((column, index) => {
          const canSort = sortable && column.sortValue !== false
          const active = canSort && sort?.key === column.key
          const filterOn = filteredKeys.has(column.key)
          const isRight = column.align === 'right'
          const more = hasMenu(column) && (
            <button
              type="button"
              data-table-more=""
              aria-label={`${nameOf(column)}: sort, filter and more${filterOn ? ' (filtered)' : ''}`}
              aria-haspopup="dialog"
              aria-expanded={menuKey === column.key}
              onClick={event => onMenu(column, event.currentTarget.closest('th') ?? event.currentTarget)}
              className={cn(
                'ltm-touch-reach inline-flex h-5 w-5 shrink-0 items-center justify-center rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                filterOn ? 'ltm-table-filtered' : 'opacity-70 hover:bg-foreground/10 hover:opacity-100 aria-expanded:bg-foreground/10 aria-expanded:opacity-100',
                isRight && '-mr-1.5',
              )}
            >
              {filterOn ? <Filter aria-hidden className="h-3 w-3" fill="currentColor" /> : <ChevronDown aria-hidden className="h-3.5 w-3.5" />}
            </button>
          )
          return (
            <th
              key={column.key}
              // Kept while the table is drawn again: the selection measures by it before this is called with the cell anew.
              ref={(cell) => { if (cell) cells.current[index] = cell }}
              scope="col"
              style={{ ...(isSqueezed && index === 0 ? { width: '100%' } : column.width ? { width: column.width } : {}), ...tablePinStyleBlock(index, pins) }}
              aria-label={more ? nameOf(column) : undefined} title={column.headerTitle}
              aria-sort={active ? (sort!.direction === 'asc' ? 'ascending' : 'descending') : undefined}
              onPointerDown={event => startMove(event, index)}
              onContextMenu={more ? (event) => { event.preventDefault(); onMenu(column, event.currentTarget) } : undefined}
              className={cn(
                padX,
                'h-[38px] whitespace-nowrap py-0 text-body',
                isTinted ? 'ltm-table-head font-semibold' : 'font-medium text-muted-foreground',
                isRight ? 'text-right' : 'text-left',
                column.headerClassName,
                !isTinted && 'ltm-table-head-plain',
                isSticky ? 'sticky top-0 z-[3]' : 'relative',
                index < pins && ['sticky z-[4]', index === pins - 1 && 'ltm-table-pin-edge'],
                moving?.key === column.key && 'opacity-50',
              )}
            >
              <span className={cn('inline-flex max-w-full items-center gap-1 align-middle', isRight && 'justify-end', !inText && 'select-none')}>
                {canSort ? (
                  <SortWords
                    inText={inText}
                    onSort={() => onSort(column)}
                    className={cn(
                      'inline-flex min-w-0 items-center gap-1 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      !isTinted && 'hover:text-foreground',
                      active && 'text-foreground',
                    )}
                  >
                    <span className="min-w-0 truncate">{column.header}</span>
                    {active
                      ? (sort!.direction === 'asc' ? <ArrowUp className="h-3 w-3 shrink-0" /> : <ArrowDown className="h-3 w-3 shrink-0" />)
                      : !more && <ArrowUpDown className="h-3 w-3 shrink-0 opacity-40" />}
                  </SortWords>
                ) : <span className="min-w-0 truncate">{column.header}</span>}
                {more}
              </span>
              {moving && moving.before === column.key && <span aria-hidden className="absolute inset-y-1 -left-px w-[3px] rounded-full bg-[var(--accent-line)]" />}
              {moving && moving.before === null && index === columns.length - 1 && <span aria-hidden className="absolute inset-y-1 right-0 w-[3px] rounded-full bg-[var(--accent-line)]" />}
              {onWiden && <span aria-hidden data-table-edge="" onPointerDown={event => startWiden(event, index)} className="ltm-table-widen" />}
            </th>
          )
        })}
        {hasActions && <th scope="col" className={cn('w-10', isTinted ? 'ltm-table-head' : 'bg-card', isSticky && 'sticky top-0 z-[3]')} aria-label="Actions" />}
      </tr>
    </thead>
  )
}
