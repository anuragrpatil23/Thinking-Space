import type { CSSProperties, KeyboardEvent, MouseEvent, ReactNode } from 'react'
import type { DataTableNowBlock } from '@/components/lego_blocks/hooks/units/useDataTableBlock'
import { DataTableBodyBlock } from '@/components/lego_blocks/units/ui/DataTableBodyBlock'
import { DataTableCellEditBlock } from '@/components/lego_blocks/units/ui/DataTableCellEditBlock'
import { DataTableHeadBlock } from '@/components/lego_blocks/units/ui/DataTableHeadBlock'
import { DataTableSelectionBlock } from '@/components/lego_blocks/units/ui/DataTableSelectionBlock'
import { titleCutCellBlock } from '@/components/lego_blocks/units/tableCellCutBlock'
import { hintMadeOfBlock } from '@/components/lego_blocks/units/tableMadeOfBlock'
import type { DataTableColumnBlock } from '@/components/lego_blocks/units/ui/dataTableTypesBlock'
import { nextTableSortBlock } from '@/services/lego_blocks/units/dataTableRowsBlock'
import { moveTableColumnBlock, TABLE_SIZE_BLOCK } from '@/services/lego_blocks/units/tableLayoutBlock'
import { tableColumnNameBlock } from '@/services/lego_blocks/units/tableValuesBlock'
import { cn } from '@/lib/utils'

function Head<T>({ table }: { table: DataTableNowBlock<T> }) {
  const { asked, refs, columns, view, pins, widths, spec, menus, filters } = table
  const { canArrange, isPhone, isCards, sort } = columns
  const isFiltered = (column: DataTableColumnBlock<T>) => view.filterColumns.some(entry => entry.key === column.key)
  const hasMenu = (column: DataTableColumnBlock<T>) => (isPhone && !isCards
    ? isFiltered(column)
    : (asked.sortable && column.sortValue !== false) || isFiltered(column) || (canArrange && columns.shown.length > 1))
  return (
    <DataTableHeadBlock
      columns={columns.shown}
      nameOf={tableColumnNameBlock}
      cells={refs.heads}
      sort={sort}
      sortable={asked.sortable}
      filteredKeys={new Set(filters.said.map(filter => filter.key))}
      menuKey={menus.open?.kind === 'heading' ? menus.open.key : null}
      hasMenu={hasMenu}
      onSort={column => columns.setSort(nextTableSortBlock(sort, column.key, column.sortFirst))}
      onMenu={(column, anchor) => menus.pressHeading(column.key, anchor)}
      movesFrom={canArrange && !asked.inText ? columns.fixed : Infinity}
      onMove={(key, before) => columns.change({ order: moveTableColumnBlock(columns.all.map(column => column.key), key, before) })}
      onWiden={widths.widen}
      pins={pins.lefts.length}
      padX={spec.padX}
      isTinted={!isPhone && !asked.bare}
      isSticky={Boolean(asked.maxHeight)}
      isSqueezed={spec.isSqueezed}
      isHidden={!asked.headings}
      inText={asked.inText}
      hasActions={Boolean(asked.rowActions)}
    />
  )
}

/** The shared table itself, in the box it scrolls in, with the selected cells over it and the cell being typed in. Its children stand under the rows. */
export function DataTableBoxBlock<T>({ table, children }: { table: DataTableNowBlock<T>; children?: ReactNode }) {
  const { asked, refs, columns, pins, isAway, isEmpty, headStays, widths, shown, selection, menus, markEdges } = table
  const { compact, bare, inText, maxHeight, scrollsInParent } = asked
  const { isCards, hasCells, size } = columns
  const fills = maxHeight === 'fill'
  const hasMade = !columns.isPhone && columns.shown.some(column => column.madeOf)
  const isHeld = widths.isFixed && !isCards
  // Its first columns: a table has no title of its own, and these say which one it is
  const name = `Table: ${columns.shown.slice(0, 3).map(tableColumnNameBlock).filter(Boolean).join(', ')}`
  const { edits, store } = selection

  const presses = {
    tabIndex: 0,
    role: 'group',
    'aria-label': `${name}. The arrow keys move between cells.`,
    ...selection.handlers,
    // While a cell's menu is open the keys are the menu's: Esc closes it, and Enter does not open the row behind it.
    onKeyDown: (event: KeyboardEvent) => { if (!menus.cell) selection.handlers.onKeyDown(event) },
    onContextMenu: (event: MouseEvent) => {
      // From the keyboard (Shift+F10) it comes on the box, which has the focus: it is meant for the cell one is on.
      const on = event.target === event.currentTarget ? store.get() : null
      const cell = on && selection.lineElement(on.toLine)?.querySelector(`[data-col="${on.toColumn}"]`)
      if (cell) {
        const box = cell.getBoundingClientRect()
        event.stopPropagation()
        if (!cell.dispatchEvent(new window.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: box.left + box.width / 2, clientY: box.top + box.height / 2, button: 2 }))) event.preventDefault()
        return
      }
      const at = selection.cellAt(event.target)
      // The words selected in a cell have the system's own menu.
      if (!at || (inText && window.getSelection()?.isCollapsed === false)) return
      const isNew = selection.pick(at.line, at.column)
      // Something in the cell opened a menu of its own.
      if (event.defaultPrevented) return
      event.preventDefault()
      menus.showCell({ x: event.clientX, y: event.clientY, line: at.line, column: at.column, on: event.target as Element, isNew })
    },
  }
  return (
    <div ref={refs.frame} style={size === TABLE_SIZE_BLOCK.usual ? undefined : { zoom: size / 100, '--table-zoom': size / 100 } as CSSProperties} className={cn('ltm-table-fades relative', fills && 'min-h-0 flex-1', headStays && 'ltm-table-stays', (isAway || isEmpty) && 'hidden')}>
      <div
        ref={refs.box}
        data-editing={edits.editing ? '' : undefined}
        onScroll={markEdges}
        style={maxHeight ? { maxHeight: fills ? columns.height ?? '100%' : maxHeight } : undefined}
        {...(hasCells ? presses : undefined)}
        onPointerOver={(event) => { if (isHeld) titleCutCellBlock(event); if (hasMade) hintMadeOfBlock(event) }}
        className={cn(fills ? 'absolute inset-x-0 top-0' : 'relative', !scrollsInParent && ['ltm-table-scroll', maxHeight ? 'overflow-auto' : 'overflow-x-auto'], asked.captureWheel && 'overscroll-contain')}
      >
        {hasCells && <DataTableSelectionBlock store={store} placeOf={selection.placeOf} />}
        {edits.editing && <DataTableCellEditBlock edits={edits} columns={columns.shown} count={shown.count} rowAt={line => selection.rowAt(line)?.key ?? null} placeOf={selection.placeOf} lineElement={selection.lineElement} reveal={selection.reveal} />}
        <table
          aria-label={name}
          data-shared-table=""
          data-in-text={inText ? '' : undefined}
          data-pins={pins.wanted > 0 ? '' : undefined}
          aria-colcount={widths.drawn ? columns.shown.length : undefined}
          className={cn('border-collapse', isHeld && 'ltm-table-held', compact ? 'text-label' : 'text-body', isCards || widths.isFixed ? 'w-full table-fixed' : asked.naturalWidth ? 'w-max min-w-full' : 'w-full', bare && !compact && '[&_.ltm-table-group]:px-0 [&_.ltm-table-note]:px-0 [&_tr>*:first-child]:pl-0 [&_tr>*:last-child]:pr-0 [&_th:last-child_[data-table-more]]:mr-0')}
          style={widths.table ? { width: widths.table } : undefined}
        >
          {widths.isFixed && (
            <colgroup>
              {columns.shown.map((column, at) => <col key={column.key} style={widths.cols[at] ? { width: widths.cols[at] } : undefined} />)}
              {asked.rowActions && <col className="w-10" />}
            </colgroup>
          )}
          {!isCards && <Head table={table} />}
          <DataTableBodyBlock table={table}>{children}</DataTableBodyBlock>
        </table>
      </div>
    </div>
  )
}
