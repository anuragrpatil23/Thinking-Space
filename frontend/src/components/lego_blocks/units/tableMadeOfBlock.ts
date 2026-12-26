import type { PointerEvent } from 'react'
import type { TableColumnsBlock } from '@/components/lego_blocks/hooks/units/useTableColumnsBlock'
import type { useTableGroupsBlock } from '@/components/lego_blocks/hooks/units/useTableGroupsBlock'
import type { DataTableAskedBlock } from '@/components/lego_blocks/units/ui/dataTableAskedBlock'
import type { DataTableColumnBlock, DataTableGroupBlock } from '@/components/lego_blocks/units/ui/dataTableTypesBlock'
import type { MadeOfBlock } from '@/services/lego_blocks/units/madeOfBlock'
import { getStorageItem, setStorageItem, STORAGE_KEYS } from '@/services/lego_blocks/units/storageKeyBlock'
import { drawnTableCellBlock } from '@/services/lego_blocks/units/tableCellDrawnBlock'
import { tableColumnNameBlock, wordsOfNodeBlock, type TableColumnReadBlock } from '@/services/lego_blocks/units/tableValuesBlock'

// What a figure of the shared table is made of: a cell's by its column's `madeOf`, a group's sum by the rows in the group.

const PLACE = { depth: 0, folds: false, open: true, position: 1, grouped: true }
/** A cell in words, as it is drawn. */
export const tableCellWordsBlock = <T>(column: DataTableColumnBlock<T>, row: T): string => wordsOfNodeBlock(drawnTableCellBlock(column, row, PLACE))

/** A group's total as the rows it is the sum of, each of which opens in turn; null for a column whose figures do not. */
export function tableGroupMadeOfBlock<T>({ group, column, asked, columns, grouping, readOf }: {
  group: DataTableGroupBlock
  column: DataTableColumnBlock<T>
  asked: DataTableAskedBlock<T>
  columns: TableColumnsBlock<T>
  grouping: ReturnType<typeof useTableGroupsBlock<T>>
  readOf: ReadonlyMap<string, TableColumnReadBlock<T>>
}): (() => MadeOfBlock) | null {
  const read = readOf.get(column.key)
  const { groupOf } = grouping
  const total = group.totals?.[column.key]
  if (!column.madeOf || !groupOf || !read?.stored || read.kind !== 'number' || total === undefined || total === null) return null
  return () => {
    // Rows that say what those under them come to are the page's own group's parts; in a list of all rows they would count twice.
    const members = grouping.rows.filter(row => groupOf(row) === group.id && (grouping.isOwn || !asked.isTotalRow?.(row)))
    const amountOf = (row: T) => { const value = read.stored!(row); return typeof value === 'number' ? value : null }
    const amount = members.reduce((sum, row) => sum + (amountOf(row) ?? 0), 0)
    const name = columns.shown.find(one => one.key === asked.opensFrom) ?? columns.shown[0]
    const format = column.formatValue
    // The page wrote its own group's total: a sum only when it reads as one. An average is no sum that is wrong.
    const isSum = !grouping.isOwn || wordsOfNodeBlock(total) === (format ? format(amount) : String(amount))
    return {
      title: `${wordsOfNodeBlock(group.label)} · ${tableColumnNameBlock(column)}`,
      amount,
      words: isSum ? undefined : wordsOfNodeBlock(total),
      format,
      addsUp: isSum,
      rows: members.map(row => ({ id: asked.rowKey(row), label: tableCellWordsBlock(name, row) || '—', amount: amountOf(row), madeOf: column.madeOf!(row) ?? undefined })),
    }
  }
}

const HINT = 'Right-click to see what makes this up'

/** Once somebody opened such a card, the hint has done its work. */
export const learnMadeOfBlock = () => setStorageItem(STORAGE_KEYS.tableMadeOfUsed, '1')

/** Under the pointer, until then: how to open what a figure is made of. The dotted line stays and says that it can. */
export function hintMadeOfBlock({ target }: Pick<PointerEvent, 'target'>): void {
  const cell = target instanceof Element ? target.closest<HTMLElement>('td[data-made-of]') : null
  if (!cell || (cell.title && cell.title !== HINT)) return
  if (getStorageItem(STORAGE_KEYS.tableMadeOfUsed) === null) cell.title = HINT
  else cell.removeAttribute('title')
}
