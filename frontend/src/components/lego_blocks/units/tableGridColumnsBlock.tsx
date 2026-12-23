import type { ReactNode } from 'react'
import { createTextColumn, keyColumn, type Column } from 'react-datasheet-grid'
import TableShownCellBlock, { type TableGridLookBlock } from '@/components/lego_blocks/units/TableShownCellBlock'
import { tableColumnNameBlock, tableRowKeyBlock, type TableGridRowBlock } from '@/services/lego_blocks/units/tableDocumentEditBlock'

// The columns of a table's grid.

const text = createTextColumn<string | null>()

export function tableGridColumnsBlock({ count, isEditing, locked, look }: {
  count: number
  isEditing: boolean
  /** A cell that cannot be typed in: a formula, a part of a merged cell. */
  locked: (row: number, col: number) => boolean
  look: TableGridLookBlock
}): Array<Partial<Column<TableGridRowBlock>>> {
  return Array.from({ length: count }, (_, col) => {
    const key = tableRowKeyBlock(col)
    const title: ReactNode = (
      <div className="flex h-full w-full items-center" title={isEditing ? 'Right-click for column actions' : undefined}>
        {tableColumnNameBlock(col)}
      </div>
    )
    return {
      ...keyColumn<TableGridRowBlock>(key, {
        ...text,
        component: TableShownCellBlock as never,
        columnData: { ...look, col } as never,
        disabled: ({ rowIndex }) => !isEditing || locked(rowIndex, col),
      }),
      id: key,
      title,
      headerClassName: `ts-table-column-header ts-table-column-header-${col}`,
      minWidth: 120,
    }
  })
}
