import type { ReactNode } from 'react'
import type { DataTableColumnBlock, DataTableRowPlaceBlock } from '@/components/lego_blocks/units/ui/dataTableTypesBlock'
import { formatTabDayBlock } from '@/services/lego_blocks/units/tabFormatBlock'

const DAY = /^\d{4}-\d{2}-\d{2}$/

/**
 * What a cell of the shared table shows, on the Mac, on a phone's card and in the quick look alike.
 * A column with no `cell` shows its stored value as a person writes it: a figure by `formatValue`,
 * a day as "Dec 3", a list with commas.
 */
export function drawnTableCellBlock<T>(column: DataTableColumnBlock<T>, row: T, place: DataTableRowPlaceBlock): ReactNode {
  if (column.cell) return column.cell(row, place)
  const own = (row as Record<string, unknown>)[column.key]
  const stored = own === undefined && column.value ? column.value(row) : own
  if (typeof stored === 'number' && column.formatValue) return column.formatValue(stored)
  if (typeof stored === 'string' && DAY.test(stored)) return formatTabDayBlock(stored)
  if (Array.isArray(stored) && stored.every(part => typeof part === 'string')) return stored.join(', ')
  return stored as ReactNode
}
