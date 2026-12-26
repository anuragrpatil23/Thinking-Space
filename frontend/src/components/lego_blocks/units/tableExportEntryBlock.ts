import type { TableColumnsBlock } from '@/components/lego_blocks/hooks/units/useTableColumnsBlock'
import type { useTableGroupsBlock } from '@/components/lego_blocks/hooks/units/useTableGroupsBlock'
import type { TableShownLinesBlock } from '@/components/lego_blocks/hooks/units/useTableLinesBlock'
import type { ContextMenuEntryBlock } from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import type { DataTableAskedBlock } from '@/components/lego_blocks/units/ui/dataTableAskedBlock'
import { downloadFileBlock } from '@/services/lego_blocks/integrations/downloadFileBlock'
import { csvFilePartsBlock, csvTextBlock } from '@/services/lego_blocks/units/csvLineBlock'
import { tableExportBlock } from '@/services/lego_blocks/units/tableExportBlock'
import type { TableColumnReadBlock } from '@/services/lego_blocks/units/tableValuesBlock'

/** "Export what is shown" in the shared table's menu. What is in the file is worked out at the press, and handed over in the same turn: a phone opens its share sheet only then. */
export function tableExportEntryBlock<T>({ asked, columns, grouping, readOf, linesOf }: {
  asked: DataTableAskedBlock<T>
  columns: TableColumnsBlock<T>
  grouping: ReturnType<typeof useTableGroupsBlock<T>>
  readOf: ReadonlyMap<string, TableColumnReadBlock<T>>
  linesOf: TableShownLinesBlock<T>['allLines']
}): ContextMenuEntryBlock {
  const save = () => {
    // Those that are on, also one there is no room for just now.
    const on = columns.all.filter(column => !columns.hidden.includes(column.key))
    // Divided by months the days say it themselves; divided by a column that is on, so does the column.
    const isSaid = on.some(column => column.key === grouping.by)
    const { header, rows } = tableExportBlock({ lines: linesOf(), columns: on, readOf, groupName: grouping.groups && !isSaid ? grouping.now ?? 'Group' : null })
    const name = (asked.exportName ?? asked.rowWord ?? 'table').replace(/[/\\:]/g, '-')
    downloadFileBlock(`${name}.csv`, csvFilePartsBlock(csvTextBlock(header, rows)), 'text/csv;charset=utf-8')
  }
  return { key: '#export', label: 'Export what is shown', onClick: save }
}
