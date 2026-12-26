import type { PointerEvent, ReactNode } from 'react'
import type { DataTableNowBlock } from '@/components/lego_blocks/hooks/units/useDataTableBlock'
import type { DataTableColumnBlock, DataTableGroupBlock } from '@/components/lego_blocks/units/ui/dataTableTypesBlock'
import type { MadeOfBlock, MadeOfLikeBlock, MadeOfStepBlock } from '@/services/lego_blocks/units/madeOfBlock'
import { getStorageItem, setStorageItem, STORAGE_KEYS } from '@/services/lego_blocks/units/storageKeyBlock'
import { drawnTableCellBlock } from '@/services/lego_blocks/units/tableCellDrawnBlock'
import { tableColumnNameBlock, wordsOfNodeBlock } from '@/services/lego_blocks/units/tableValuesBlock'

// What a figure of the shared table is made of: a cell's by its column's `madeOf`, a group's sum by the rows in the group.
// Beside it stands the rest of its row, so that the same card is the quick look at a row.

const PLACE = { depth: 0, folds: false, open: true, position: 1, grouped: true }
/** A cell in words, as it is drawn. */
export const tableCellWordsBlock = <T>(column: DataTableColumnBlock<T>, row: T): string => wordsOfNodeBlock(drawnTableCellBlock(column, row, PLACE))

/** What a card of the table is about: a row, or a group; and which of its figures is asked after, if one is. */
export type TableCardOfBlock = { row: string; column?: string } | { group: string; column: string }

const drawn = <T>(column: DataTableColumnBlock<T>, row: T): ReactNode => {
  const value = drawnTableCellBlock(column, row, PLACE)
  return value === null || value === undefined || value === '' ? '—' : value
}

/** A row with all its columns, the hidden ones too; with `column`, what that figure is made of stands first. */
export function tableRowStepBlock<T>(table: DataTableNowBlock<T>, row: T, column?: string, onOpen?: () => void): MadeOfStepBlock {
  const { asked, columns } = table
  const [name, ...others] = columns.all
  const made = columns.all.find(one => one.key === column)?.madeOf?.(row)?.()
  const beside = {
    facts: others.filter(one => !made || one.key !== column).map(one => ({
      label: tableColumnNameBlock(one),
      value: drawn(one, row),
      madeOf: one.madeOf?.(row) ? () => tableRowStepBlock(table, row, one.key, onOpen) : undefined,
    })),
    papers: asked.rowPapers?.(row),
    onOpen: onOpen ?? (table.selection.canOpen(row, asked.rowFolds?.(row) ?? false) ? () => asked.onRowClick!(row) : undefined),
  }
  return made ? { ...beside, ...made } : { ...beside, title: tableCellWordsBlock(name, row) || 'This row', heading: drawn(name, row) }
}

/** A group's total as the rows it is the sum of, each of which opens in turn; null for a column whose figures do not. */
export function tableGroupMadeOfBlock<T>(table: DataTableNowBlock<T>, group: DataTableGroupBlock, column: DataTableColumnBlock<T>): (() => MadeOfBlock) | null {
  const { asked, columns, grouping, readOf } = table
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
      rows: members.map(row => ({ id: asked.rowKey(row), label: tableCellWordsBlock(name, row) || '—', amount: amountOf(row), madeOf: () => tableRowStepBlock(table, row, column.key) })),
      // Their own figures lead on from the row's page, not from a card over the panel.
      like: { rows: members, columns: columns.shown.map(one => ({ ...one, madeOf: undefined })), rowKey: asked.rowKey } as unknown as MadeOfLikeBlock,
      facts: columns.all.flatMap((one) => {
        const value = group.totals?.[one.key]
        return one === column || value === undefined || value === null ? [] : [{ label: tableColumnNameBlock(one), value, madeOf: tableGroupMadeOfBlock(table, group, one) ?? undefined }]
      }),
    }
  }
}

const HINT = 'Click the number to see what makes it up'

/** Once somebody opened such a card, the hint has done its work. */
export const learnMadeOfBlock = () => setStorageItem(STORAGE_KEYS.tableMadeOfUsed, '1')

/** Under the pointer, until then: how to open what a figure is made of. The dotted line stays and says that it can. */
export function hintMadeOfBlock({ target }: Pick<PointerEvent, 'target'>): void {
  const cell = target instanceof Element ? target.closest<HTMLElement>('td[data-made-of]') : null
  if (!cell || (cell.title && cell.title !== HINT)) return
  if (getStorageItem(STORAGE_KEYS.tableMadeOfUsed) === null) cell.title = HINT
  else cell.removeAttribute('title')
}
