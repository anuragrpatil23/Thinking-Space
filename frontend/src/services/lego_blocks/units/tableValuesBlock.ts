import { Children, isValidElement, type ReactNode } from 'react'

// What a table's column holds, apart from how it is drawn: the value a copy, a
// sum, a filter and Find read. A figure always comes from the row's stored
// value. Only a copy may fall back on the words of the drawn cell, for a column
// that has nothing else (DataTableBlock).

export type TableColumnKindBlock = 'number' | 'date' | 'text'
export type TableStoredValueBlock = string | number | null

export interface TableValueColumnBlock<T> {
  key: string
  header: ReactNode
  headerTitle?: string
  filterName?: string
  align?: 'left' | 'right'
  cell?: (row: T, place: never) => ReactNode
  value?: (row: T) => string | number | null | undefined
  sortValue?: ((row: T) => string | number | boolean | null | undefined) | false
  filterValue?: (row: T) => string | null | undefined
  filterLabel?: (value: string) => string
}

export interface TableColumnReadBlock<T> {
  key: string
  name: string
  kind: TableColumnKindBlock
  /** The stored value; `null` for an empty one. Left out when the column has only a drawing. */
  stored?: (row: T) => TableStoredValueBlock
  /** The stored value as the person reads it: a code as its name, a day as they write it. */
  say: (value: TableStoredValueBlock) => string
}

/** How many filled rows decide what a column holds. */
const SAMPLE = 40
const DAY = /^\d{4}-\d{2}-\d{2}/

const clean = (value: unknown): TableStoredValueBlock => {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null
}

/** A column's name where words are needed. */
export function tableColumnNameBlock<T>(column: Pick<TableValueColumnBlock<T>, 'key' | 'header' | 'headerTitle' | 'filterName'>): string {
  return column.filterName ?? (typeof column.header === 'string' ? column.header : wordsOfNodeBlock(column.header) || column.headerTitle || column.key)
}

export function tableColumnReadBlock<T>(column: TableValueColumnBlock<T>, rows: readonly T[]): TableColumnReadBlock<T> {
  const sampled = (read: (row: T) => unknown) => {
    const found: Array<string | number> = []
    for (let at = 0; at < rows.length && at < SAMPLE * 5 && found.length < SAMPLE; at += 1) {
      const value = clean(read(rows[at]))
      if (value !== null) found.push(value)
    }
    return found
  }
  const { value, sortValue, filterValue } = column
  const raw = (row: T) => (row as Record<string, unknown> | null)?.[column.key]
  const areNumbers = (values: Array<string | number>) => values.length > 0 && values.every(entry => typeof entry === 'number')
  let read: ((row: T) => unknown) | undefined
  if (value) read = value
  else {
    const own = sampled(raw)
    const sorts = sortValue ? sampled(sortValue) : []
    // What it sorts by may be a rank (a status, 0 to 3), never to be copied or
    // added up; at the right, where figures stand, it is the figure.
    if (sortValue && column.align === 'right' && areNumbers(sorts) && !areNumbers(own)) read = sortValue
    else if (own.length > 0) read = raw
    else if (filterValue) read = filterValue
    else if (sortValue && sorts.length > 0 && !areNumbers(sorts)) read = sortValue
  }
  const values = read ? sampled(read) : []
  const kind: TableColumnKindBlock = areNumbers(values) ? 'number'
    : values.length > 0 && values.every(entry => typeof entry === 'string' && DAY.test(entry)) ? 'date' : 'text'
  const label = column.filterLabel
  return {
    key: column.key,
    name: tableColumnNameBlock(column),
    kind,
    stored: read && (row => clean(read(row))),
    say: entry => (entry === null ? '' : typeof entry === 'string' && label && (!filterValue || read === filterValue || read === raw) ? label(entry) : String(entry)),
  }
}

/** The words in something drawn, without drawing it: text and numbers, through the elements that hold them. */
export function wordsOfNodeBlock(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === 'boolean') return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return Children.toArray(node).map(wordsOfNodeBlock).filter(Boolean).join(' ').replace(/\s+/g, ' ').trim()
  if (isValidElement<{ children?: ReactNode; label?: ReactNode; primary?: ReactNode; secondary?: ReactNode }>(node)) {
    const { children, label, primary, secondary } = node.props
    return children !== undefined ? wordsOfNodeBlock(children) : wordsOfNodeBlock([primary ?? label, secondary])
  }
  return ''
}

export interface TableSumBlock { count: number; total: number; average: number }

/** The total and average of a run of values; empty ones are left out of both. `null` when there is no figure. */
export function sumTableValuesBlock(values: Iterable<TableStoredValueBlock>): TableSumBlock | null {
  let count = 0
  let total = 0
  for (const value of values) {
    if (typeof value !== 'number') continue
    count += 1
    total += value
  }
  // 0.1 + 0.2: a sum is shown to the digit the numbers had, not to the machine's.
  const tidy = (value: number) => Number(value.toPrecision(12))
  return count === 0 ? null : { count, total: tidy(total), average: tidy(total / count) }
}
