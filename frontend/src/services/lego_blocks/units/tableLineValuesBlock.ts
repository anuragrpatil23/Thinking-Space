import type { DataTableColumnBlock } from '@/components/lego_blocks/units/ui/dataTableTypesBlock'
import type { TableLineBlock, TableLinesBlock } from '@/services/lego_blocks/units/tableLinesBlock'
import type { TableSelectionBoxBlock } from '@/services/lego_blocks/units/tableSelectionBlock'
import { isTableMoneyBlock, sumTableValuesBlock, wordsOfNodeBlock, type TableColumnReadBlock, type TableStoredValueBlock } from '@/services/lego_blocks/units/tableValuesBlock'

// What the shared table's lines hold, for a copy, the sum in the bar and the chart.

type Group = { id: string }
interface Table<T, G extends Group> {
  lines: TableLinesBlock<T, G>
  columns: ReadonlyArray<DataTableColumnBlock<T>>
  readOf: ReadonlyMap<string, TableColumnReadBlock<T>>
  /** Its lines are divided into groups, each with a line of its own. */
  grouped: boolean
  isTotalRow?: (row: T) => boolean
}

/** One line's values from one column to another as they are copied: the stored ones, and the drawn words where a column has nothing stored. */
export function copiedTableLineBlock<T, G extends Group>({ lines, columns, readOf, grouped }: Table<T, G>, at: number, left: number, right: number): TableStoredValueBlock[] | null {
  const line = lines.at(at)
  if (line?.kind !== 'row') return null
  const { row, depth, folds, open } = line.item
  const values = columns.slice(left, right + 1).map((column): TableStoredValueBlock => {
    const read = readOf.get(column.key)
    if (read?.stored) return read.stored(row)
    return column.cell ? wordsOfNodeBlock(column.cell(row, { depth, folds, open, position: line.position, grouped })) || null : null
  })
  // In a sheet, what is under a row is set in by spaces, as it is in the table by its place.
  if (left === 0 && depth > 0 && values[0] !== null) values[0] = `${'    '.repeat(depth)}${values[0]}`
  return values
}

/** The rows of a block of lines, without a group's own line and the rows that say what others come to. */
export function* tableRowsWithinBlock<T, G extends Group>({ lines, isTotalRow }: Pick<Table<T, G>, 'lines' | 'isTotalRow'>, { top, bottom }: Pick<TableSelectionBoxBlock, 'top' | 'bottom'>): Generator<T> {
  for (let line = top; line <= bottom; line += 1) {
    const one: TableLineBlock<T, G> | undefined = lines.at(line)
    if (one?.kind === 'row' && !isTotalRow?.(one.item.row)) yield one.item.row
  }
}

/** What a block of cells comes to. Litres and dollars have no total together, so there is a sum for one column of numbers only. */
export function sumTableCellsBlock<T, G extends Group>(table: Table<T, G>, box: TableSelectionBoxBlock) {
  const { lines, columns, readOf, grouped } = table
  const { top, bottom, left, right } = box
  let drawn = bottom - top + 1
  if (grouped) for (let line = top; line <= bottom; line += 1) if (lines.at(line)?.kind !== 'row') drawn -= 1
  const figures = columns.slice(left, right + 1).filter(column => readOf.get(column.key)?.kind === 'number')
  const [only] = figures
  const stored = only && readOf.get(only.key)?.stored
  const sum = figures.length === 1 ? sumTableValuesBlock((function* () {
    for (const row of tableRowsWithinBlock(table, box)) yield stored ? stored(row) : null
  })(), isTableMoneyBlock(only.formatValue)) : null
  return { cells: drawn * (right - left + 1), columns: right - left + 1, sum, say: only?.formatValue }
}
