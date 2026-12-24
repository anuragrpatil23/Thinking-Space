import { createTextColumn, type CellComponent } from 'react-datasheet-grid'
import { tableCellNameBlock } from '@/services/lego_blocks/units/tableDocumentEditBlock'

export interface TableGridLookBlock {
  shown: (row: number, col: number) => string
  /** The number format, by name: with another one the same value shows other words. */
  format: (row: number, col: number) => string
}

const text = createTextColumn<string | null>()
const TextCell = text.component as CellComponent<string | null, object>

/** A cell that shows what its file shows (25.60%), and is typed in as it is (25.6%). */
export default function TableShownCellBlock({ columnData, ...props }: Parameters<CellComponent<string | null, TableGridLookBlock & { col: number }>>[0]) {
  const name = tableCellNameBlock(props.rowIndex, columnData.col)
  // The grid's own field takes no name; the box around it takes no room.
  return (
    <div className="contents" ref={box => box?.querySelector('input')?.setAttribute('aria-label', name)}><TextCell
      key={columnData.format(props.rowIndex, columnData.col)}
      {...props}
      columnData={{ ...text.columnData, formatBlurredInput: () => columnData.shown(props.rowIndex, columnData.col) }}
    /></div>
  )
}
