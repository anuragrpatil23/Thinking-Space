import type { DataTableColumnBlock } from '@/components/lego_blocks/units/ui/dataTableTypesBlock'
import { copiedTableLineBlock } from '@/services/lego_blocks/units/tableLineValuesBlock'
import type { TableLinesBlock } from '@/services/lego_blocks/units/tableLinesBlock'
import { tableColumnNameBlock, wordsOfNodeBlock, type TableColumnReadBlock, type TableStoredValueBlock } from '@/services/lego_blocks/units/tableValuesBlock'

/**
 * What a table shows, as the rows of a file: its headings, then each row's stored values as a copy gives them, so that a
 * figure adds up in a sheet and a day is YYYY-MM-DD. `groupName`: the groups stand in a first column of that name, as
 * a line of their own would be a row of nothing; null where a column on screen says the same.
 */
export function tableExportBlock<T, G extends { id: string; label: Parameters<typeof wordsOfNodeBlock>[0] }>({ lines, columns, readOf, groupName }: {
  /** All of them, none folded away. */
  lines: TableLinesBlock<T, G>
  columns: ReadonlyArray<DataTableColumnBlock<T>>
  readOf: ReadonlyMap<string, TableColumnReadBlock<T>>
  groupName: string | null
}): { header: string[]; rows: TableStoredValueBlock[][] } {
  const rows: TableStoredValueBlock[][] = []
  let group = ''
  for (let at = 0; at < lines.count; at += 1) {
    const line = lines.at(at)
    if (line?.kind === 'group') { group = wordsOfNodeBlock(line.group.label); continue }
    const values = copiedTableLineBlock({ lines, columns, readOf, grouped: true }, at, 0, columns.length - 1)
    if (values) rows.push(groupName === null ? values : [group, ...values])
  }
  const names = columns.map(tableColumnNameBlock)
  return { header: groupName === null ? names : [groupName, ...names], rows }
}
