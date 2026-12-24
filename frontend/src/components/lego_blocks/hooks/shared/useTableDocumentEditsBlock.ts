import { useCallback, useEffect, useMemo, useState } from 'react'
import type { TableFileBlock } from '@/components/lego_blocks/hooks/shared/useTableFileBlock'
import type { TableCellFormatBlock, TableSheetBlock } from '@/services/lego_blocks/units/tableDocumentSchemaBlock'
import {
  ensureTableRectBlock,
  mutateActiveSheetBlock,
  tableRowsFromGridBlock,
  withFormatBlock,
  withNewSheetBlock,
  withoutColumnBlock,
  withoutFormulaBlock,
  withRowsAndColumnsBlock,
  type TableGridRowBlock,
  type TableRangeBlock,
} from '@/services/lego_blocks/units/tableDocumentEditBlock'

interface CellPlaceBlock { row: number; col: number }

const FIRST_CELL_BLOCK: CellPlaceBlock = { row: 0, col: 0 }
const ONLY_FIRST_CELL_BLOCK = { min: FIRST_CELL_BLOCK, max: FIRST_CELL_BLOCK }

const clampBlock = (value: number, max: number) => Math.max(0, Math.min(max, value))

/* The open sheet of a table: which cells are chosen, and what can be done to
   them. Every change goes through the file's `change`. */
export function useTableDocumentEditsBlock({ draft, change, loading }: Pick<TableFileBlock, 'draft' | 'change' | 'loading'>) {
  const [cell, setCell] = useState<CellPlaceBlock>(FIRST_CELL_BLOCK)
  const [selection, setSelection] = useState<{ min: CellPlaceBlock; max: CellPlaceBlock }>(ONLY_FIRST_CELL_BLOCK)
  /** A cell the grid has to bring into view: that of a new column. */
  const [reveal, setReveal] = useState<CellPlaceBlock | null>(null)

  const choose = useCallback((to: CellPlaceBlock, from: CellPlaceBlock = to) => {
    setCell(to)
    setSelection({ min: from, max: to })
    setReveal(null)
  }, [])
  useEffect(() => { if (loading) choose(FIRST_CELL_BLOCK) }, [choose, loading])

  const sheet = useMemo(() => draft?.sheets.find(({ id }) => id === draft.activeSheetId) ?? draft?.sheets[0] ?? null, [draft])
  const columnCount = useMemo(() => (sheet?.rows ?? []).reduce((most, row) => Math.max(most, row.length), 1), [sheet])
  const rows = useMemo(() => ensureTableRectBlock(sheet?.rows ?? [], Math.max(1, sheet?.rows.length ?? 0), columnCount), [columnCount, sheet])
  const lastRow = rows.length - 1
  const lastCol = columnCount - 1

  const range = useMemo((): TableRangeBlock => {
    const { min, max } = selection
    return {
      start: { row: clampBlock(Math.min(min.row, max.row), lastRow), col: clampBlock(Math.min(min.col, max.col), lastCol) },
      end: { row: clampBlock(Math.max(min.row, max.row), lastRow), col: clampBlock(Math.max(min.col, max.col), lastCol) },
    }
  }, [lastCol, lastRow, selection])

  const changeRows = useCallback((updater: (rows: TableSheetBlock['rows']) => TableSheetBlock['rows']) => {
    change((current) => mutateActiveSheetBlock(current, (open) => ({ ...open, rows: updater(open.rows) })))
  }, [change])

  return {
    sheet,
    /** Its cells, every row equally long. */
    rows,
    columnCount,
    range,
    /** The first chosen cell. */
    chosen: rows[range.start.row]?.[range.start.col] ?? null,
    reveal,

    onActiveCell: (at: CellPlaceBlock | null) => {
      if (at) setCell({ row: clampBlock(at.row, lastRow), col: clampBlock(at.col, lastCol) })
    },
    onSelection: (next: { min: CellPlaceBlock; max: CellPlaceBlock } | null) => {
      if (!next) return
      setSelection({
        min: { row: clampBlock(next.min.row, lastRow), col: clampBlock(next.min.col, lastCol) },
        max: { row: clampBlock(next.max.row, lastRow), col: clampBlock(next.max.col, lastCol) },
      })
    },
    onGridRows: (grid: TableGridRowBlock[]) => {
      changeRows((before) => tableRowsFromGridBlock(ensureTableRectBlock(before, Math.max(1, before.length), columnCount), grid, columnCount))
    },

    format: (updater: (format: TableCellFormatBlock | undefined) => TableCellFormatBlock | undefined) => {
      changeRows((before) => withFormatBlock(before, range, updater))
    },
    replaceFormula: () => changeRows((before) => withoutFormulaBlock(before, range.start.row, range.start.col)),
    openSheet: (id: string) => {
      change((current) => ({ ...current, activeSheetId: id }))
      choose(FIRST_CELL_BLOCK)
    },
    addSheet: () => {
      change(withNewSheetBlock)
      choose(FIRST_CELL_BLOCK)
    },
    addRowsAndColumns: (rowsAsked: number, columnsAsked: number) => {
      const newRows = Math.max(0, Math.round(rowsAsked))
      const newColumns = Math.max(0, Math.round(columnsAsked))
      if (newRows === 0 && newColumns === 0) return
      changeRows((before) => withRowsAndColumnsBlock(before, newRows, newColumns, columnCount))
      const row = newRows > 0 ? rows.length : clampBlock(cell.row, lastRow)
      const to = { row, col: newColumns > 0 ? lastCol + newColumns : clampBlock(cell.col, lastCol) }
      choose(to, { row, col: newColumns > 0 ? columnCount : to.col })
      if (newColumns > 0) setReveal(to)
    },
    deleteColumn: (col: number) => {
      if (columnCount <= 1) return
      changeRows((before) => withoutColumnBlock(before, col, columnCount))
      choose({ row: clampBlock(cell.row, lastRow), col: clampBlock(col - 1, columnCount - 2) })
    },
  }
}

export type TableDocumentEditsBlock = ReturnType<typeof useTableDocumentEditsBlock>
