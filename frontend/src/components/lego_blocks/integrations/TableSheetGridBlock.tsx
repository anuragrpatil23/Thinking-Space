import { useEffect, useId, useMemo, useRef } from 'react'
import { DataSheetGrid, type DataSheetGridRef } from 'react-datasheet-grid'
import 'react-datasheet-grid/dist/style.css'
import '@/themes/tableGrid.css'
import type { TableDocumentEditsBlock } from '@/components/lego_blocks/hooks/shared/useTableDocumentEditsBlock'
import { useTableGridMenuBlock } from '@/components/lego_blocks/hooks/shared/useTableGridMenuBlock'
import { tableGridColumnsBlock } from '@/components/lego_blocks/units/tableGridColumnsBlock'
import TableGridFooterBlock from '@/components/lego_blocks/units/TableGridFooterBlock'
import ContextMenuBlock from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import { cn } from '@/lib/utils'
import { tableCellCssBlock, tableCellShownBlock } from '@/services/lego_blocks/units/tableCellLookBlock'
import {
  sanitizeFormatBlock,
  tableCellNameBlock,
  tableColumnOfKeyBlock,
  tableGridRowsBlock,
  type TableGridRowBlock,
} from '@/services/lego_blocks/units/tableDocumentEditBlock'
import type { TableDocumentBlock as TableDocumentModelBlock, TableSheetBlock } from '@/services/lego_blocks/units/tableDocumentSchemaBlock'

const formattedCellClassBlock = (row: number, col: number) => `table-cell-fmt-r${row}-c${col}`

/** The cells of one sheet, to read or to type in. */
export function TableSheetGridBlock({ path, table, sheet, edits, isEditing, onOpenOutside }: {
  path: string
  table: TableDocumentModelBlock
  sheet: TableSheetBlock
  edits: TableDocumentEditsBlock
  isEditing: boolean
  /** Opens the file in Excel, or whatever opens it here. Not on the web. */
  onOpenOutside?: () => void
}) {
  const { rows, columnCount, reveal } = edits
  const rootRef = useRef<HTMLDivElement | null>(null)
  const gridRef = useRef<DataSheetGridRef | null>(null)
  const scope = `table-document-grid-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`

  const looks = useMemo(() => rows.flatMap((row, y) => row.flatMap((cell, x) => (
    tableCellCssBlock(`.${scope} .${formattedCellClassBlock(y, x)} .dsg-input`, sanitizeFormatBlock(cell.format))
  ))).join('\n'), [rows, scope])
  const gridRows = useMemo(() => tableGridRowsBlock(rows, columnCount), [columnCount, rows])

  // Read by the cells as they draw, so the columns need not be made anew with every change.
  const shownRef = useRef({ rows, table })
  shownRef.current = { rows, table }
  const columns = useMemo(() => {
    const cellAt = (row: number, col: number) => shownRef.current.rows[row]?.[col]
    return tableGridColumnsBlock({
      count: columnCount,
      isEditing,
      locked: (row, col) => { const excel = cellAt(row, col)?.excel; return Boolean(excel?.locked) || excel?.formula !== undefined },
      look: { shown: (row, col) => tableCellShownBlock(cellAt(row, col), shownRef.current.table), format: (row, col) => cellAt(row, col)?.format?.numberFormat ?? '' },
    })
  }, [columnCount, isEditing])

  /* Two frames: a grid with another number of columns is a new grid, which
     has to have measured itself first. */
  useEffect(() => {
    if (!reveal) return
    let frame = window.requestAnimationFrame(() => {
      frame = window.requestAnimationFrame(() => {
        const container = rootRef.current?.querySelector('.dsg-container')
        if (container) container.scrollLeft = container.scrollWidth
        gridRef.current?.setActiveCell(reveal)
      })
    })
    return () => window.cancelAnimationFrame(frame)
  }, [reveal])

  // The arrows move the grid's own mark and not the focus: what it is on is said here. Written past React, which would draw every cell again.
  const said = useRef<HTMLParagraphElement>(null)
  const say = (cell: { row: number; col: number } | null) => {
    if (said.current) said.current.textContent = cell && `${tableCellNameBlock(cell.row, cell.col)}: ${tableCellShownBlock(rows[cell.row]?.[cell.col], table) || 'empty'}`
  }

  const menu = useTableGridMenuBlock({ root: rootRef, isEditing, columnCount, fixed: sheet.fixed, onDeleteColumn: edits.deleteColumn, onOpenOutside })

  return (
    <>
      {looks && <style>{looks}</style>}
      <p ref={said} aria-live="polite" className="sr-only" />
      <div ref={rootRef}>
        <DataSheetGrid<TableGridRowBlock>
          // The grid keeps the columns it started with, and they say which cells can be typed in: so also by mode.
          key={`${path}:${table.activeSheetId}:${columnCount}:${rows.length}:${isEditing}`}
          ref={gridRef}
          className={cn('ltm-table-grid', isEditing && 'is-editing', scope)}
          value={gridRows}
          onChange={edits.onGridRows}
          columns={columns}
          cellClassName={({ rowIndex, columnId }) => {
            const col = tableColumnOfKeyBlock(columnId)
            return col !== null && sanitizeFormatBlock(rows[rowIndex]?.[col]?.format) ? formattedCellClassBlock(rowIndex, col) : undefined
          }}
          height={Math.min(780, Math.max(320, gridRows.length * 36 + 84))}
          autoAddRow={isEditing}
          lockRows={!isEditing || Boolean(sheet.fixed)}
          disableContextMenu={!isEditing}
          addRowsComponent={false}
          onActiveCellChange={({ cell }) => { say(cell); edits.onActiveCell(cell) }}
          onSelectionChange={({ selection }) => edits.onSelection(selection)}
        />
      </div>
      {isEditing && <TableGridFooterBlock onAddRowsAndColumns={edits.addRowsAndColumns} />}
      {menu.place && menu.entries.length > 0 && <ContextMenuBlock entries={menu.entries} position={menu.place} onClose={menu.close} />}
    </>
  )
}
