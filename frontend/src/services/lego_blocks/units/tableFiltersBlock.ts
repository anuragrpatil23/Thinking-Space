import { formatTabMonthBlock } from '@/services/lego_blocks/units/tabFormatBlock'

// A table's filters by column heading, as Excel's AutoFilter: for each filtered
// column, the values whose rows are shown. A column with no entry is not
// filtered. An empty value is '' and is listed as (Blanks). Pure, so the table
// and its tests share it (DataTableBlock).

/** How a stored value of a column reads: the tab's own words, or a month for a day. */
export function tableFilterWordsBlock(column: { filterLabel?: (value: string) => string; filterValue?: unknown } | undefined, kind: string | undefined): (value: string) => string {
  if (column?.filterLabel) return column.filterLabel
  return value => (kind === 'date' && !column?.filterValue && /^\d{4}-\d{2}$/.test(value) ? formatTabMonthBlock(`${value}-01`) : value)
}

/** By column key, the values ticked. A column absent here shows every row. */
export type TableFiltersBlock = Readonly<Record<string, readonly string[]>>

export interface TableFilterColumnBlock<T> {
  key: string
  filterValue: (row: T) => string | readonly string[] | null | undefined
}

export interface TableFilterChoiceBlock {
  /** The stored value; '' for an empty one. */
  value: string
  count: number
}

/** The blank value, listed as (Blanks). */
export const TABLE_FILTER_BLANK_BLOCK = ''

/** Every value ticked, also one that comes later: asked for, so it is said and can be kept, and leaves no row out. */
export const TABLE_FILTER_ALL_BLOCK = '*all*'
export const isTableFilterAllBlock = (ticked: readonly string[] | null | undefined): boolean => Boolean(ticked?.includes(TABLE_FILTER_ALL_BLOCK))

/** What one row is ticked under: its value, or each of several (a note about two beds); (Blanks) with none. */
export function tableFilterValuesBlock<T>(column: TableFilterColumnBlock<T>, row: T): string[] {
  const value = column.filterValue(row)
  if (Array.isArray(value)) {
    const each = [...new Set((value as readonly string[]).map(one => one.trim()).filter(Boolean))]
    return each.length ? each : [TABLE_FILTER_BLANK_BLOCK]
  }
  return [value === null || value === undefined ? TABLE_FILTER_BLANK_BLOCK : String(value).trim()]
}

/** The rows every filter keeps; `except` leaves one column's filter out (for that column's own list). */
export function filterTableRowsBlock<T>(rows: readonly T[], columns: ReadonlyArray<TableFilterColumnBlock<T>>, filters: TableFiltersBlock, except?: string): T[] {
  const active = columns
    .filter(column => column.key !== except && filters[column.key] && !isTableFilterAllBlock(filters[column.key]))
    .map(column => ({ column, keep: new Set(filters[column.key]) }))
  if (!active.length) return rows as T[]
  return rows.filter(row => active.every(({ column, keep }) => tableFilterValuesBlock(column, row).some(value => keep.has(value))))
}

/** A column of numbers is filtered by size: more than, less than, or between the two. */
export interface TableRangeBlock { more?: number; less?: number }
export type TableRangesBlock = Readonly<Record<string, TableRangeBlock>>

/** The rows whose number lies in every range. An empty value is in none. */
export function rangeTableRowsBlock<T>(rows: readonly T[], numberOf: (key: string) => ((row: T) => unknown) | undefined, ranges: TableRangesBlock): T[] {
  const active = Object.entries(ranges).flatMap(([key, range]) => {
    const read = numberOf(key)
    return read && (range.more !== undefined || range.less !== undefined) ? [{ read, range }] : []
  })
  if (!active.length) return rows as T[]
  return rows.filter(row => active.every(({ read, range }) => {
    const value = read(row)
    return typeof value === 'number' && (range.more === undefined || value > range.more) && (range.less === undefined || value < range.less)
  }))
}

const order = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })

/**
 * The values a column's list offers, with how many rows have each: only what the
 * other columns' filters leave, as Excel does. Sorted by the stored value (so a
 * YYYY-MM-DD day runs in date order), (Blanks) last.
 */
export function tableFilterChoicesBlock<T>(rows: readonly T[], columns: ReadonlyArray<TableFilterColumnBlock<T>>, filters: TableFiltersBlock, key: string): TableFilterChoiceBlock[] {
  const column = columns.find(entry => entry.key === key)
  if (!column) return []
  const counts = new Map<string, number>()
  for (const row of filterTableRowsBlock(rows, columns, filters, key)) {
    for (const value of tableFilterValuesBlock(column, row)) counts.set(value, (counts.get(value) ?? 0) + 1)
  }
  return [...counts]
    .map(([value, count]) => ({ value, count }))
    .sort((a, b) => (a.value === '' ? 1 : b.value === '' ? -1 : order.compare(a.value, b.value)))
}

/**
 * The filters after ticking or unticking one value. Nothing ticked is no
 * filter; every one of the column's `offered` values is "all", and stays ticked.
 */
export function setTableFilterBlock(filters: TableFiltersBlock, key: string, ticked: readonly string[] | null, offered: readonly string[] = []): TableFiltersBlock {
  const next = { ...filters }
  if (!ticked?.length) delete next[key]
  else if (isTableFilterAllBlock(ticked) || (offered.length > 0 && offered.every(value => ticked.includes(value)))) next[key] = [TABLE_FILTER_ALL_BLOCK]
  else next[key] = [...ticked]
  return next
}
