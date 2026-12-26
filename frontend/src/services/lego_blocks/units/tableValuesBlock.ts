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
  filterValue?: (row: T) => string | readonly string[] | null | undefined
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
  /** Words that are sorted by a number of their own: a status, 0 to 3. */
  rank?: (row: T) => number | null
}

/** How many filled rows decide what a column holds: among the first ones, or from the first filled one on when it begins further down. */
const SAMPLE = 40
const DAY = /^\d{4}-\d{2}-\d{2}/

/** The month of a stored day, YYYY-MM; `null` for what is no day: a word that stands among them. */
export const tableMonthOfBlock = (value: TableStoredValueBlock): string | null => (typeof value === 'string' ? /^\d{4}-(?:0[1-9]|1[0-2])(?=-\d{2})/.exec(value)?.[0] ?? null : null)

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
    for (let at = 0; at < rows.length && (at < SAMPLE * 5 || found.length === 0) && found.length < SAMPLE; at += 1) {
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
    else if (filterValue) read = (row) => { const several = filterValue(row); return Array.isArray(several) ? several.join(', ') : several }
    else if (sortValue && sorts.length > 0 && !areNumbers(sorts)) read = sortValue
  }
  const values = read ? sampled(read) : []
  const kind: TableColumnKindBlock = areNumbers(values) ? 'number'
    : values.length > 0 && values.every(entry => typeof entry === 'string' && DAY.test(entry)) ? 'date' : 'text'
  const label = column.filterLabel
  const ranked = kind === 'text' && sortValue && read !== sortValue && areNumbers(sampled(sortValue)) ? sortValue : null
  return {
    key: column.key,
    name: tableColumnNameBlock(column),
    kind,
    stored: read && (row => clean(read(row))),
    rank: ranked ? (row) => { const rank = ranked(row); return typeof rank === 'number' && Number.isFinite(rank) ? rank : null } : undefined,
    say: entry => (entry === null ? '' : typeof entry === 'string' && label && (!filterValue || read === filterValue || read === raw) ? label(entry) : String(entry)),
  }
}

/** The words in something drawn, without drawing it: text and numbers, through the elements that hold them. */
export function wordsOfNodeBlock(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === 'boolean') return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return Children.toArray(node).map(wordsOfNodeBlock).filter(Boolean).join(' ').replace(/\s+/g, ' ').trim()
  if (isValidElement<{ children?: ReactNode; label?: ReactNode; name?: ReactNode; primary?: ReactNode; secondary?: ReactNode }>(node)) {
    const { children, label, name, primary, secondary } = node.props
    return children !== undefined ? wordsOfNodeBlock(children) : wordsOfNodeBlock([primary ?? label ?? name, secondary])
  }
  return ''
}

export interface TableSumBlock { count: number; total: number; average: number }

/** More decimals than this are what a division left, not what someone wrote. */
const MOST_DECIMALS = 6

/** The decimals a figure needs, never fewer than `least`: asked for each of many values, it seldom counts. */
export function tableDecimalsBlock(value: number, least = 0): number {
  let decimals = least
  while (decimals < MOST_DECIMALS) {
    const moved = Math.abs(value) * 10 ** decimals
    if (Math.abs(moved - Math.round(moved)) <= 1e-9 * Math.max(1, moved)) break
    decimals += 1
  }
  return decimals
}

/** A total or an average, no longer than the column it is of: its own decimals, for an average one more, and in money two. */
export function tidyTableSumBlock(value: number, { decimals, isAverage, isMoney }: { decimals: number; isAverage: boolean; isMoney: boolean }): number {
  const own = decimals >= MOST_DECIMALS ? 2 : decimals
  // What a sum leaves just below zero rounds to -0, and would be written so.
  return Number(value.toFixed(!isAverage ? own : isMoney ? Math.max(2, own) : own + 1)) + 0
}

/** Whether a column's figures are money, by how it writes one. */
export const isTableMoneyBlock = (say?: (value: number) => string): boolean => say !== undefined && /\p{Sc}/u.test(say(1))

/** Whether a column keeps 0.4 and shows 40%. */
export const isTableShareBlock = (say?: (value: number) => string): boolean => say !== undefined && /100.*%|%.*100/.test(say(1))
/** 0.07 as 7, without what multiplying leaves behind (7.000000000000001). */
export const tablePercentBlock = (share: number): number => Number((share * 100).toPrecision(12))

/** The total and average of a run of values; empty ones are left out of both. `null` when there is no figure. */
export function sumTableValuesBlock(values: Iterable<TableStoredValueBlock>, isMoney = false): TableSumBlock | null {
  let count = 0
  let total = 0
  let decimals = 0
  for (const value of values) {
    if (typeof value !== 'number') continue
    count += 1
    total += value
    decimals = tableDecimalsBlock(value, decimals)
  }
  const tidy = (value: number, isAverage: boolean) => tidyTableSumBlock(value, { decimals, isAverage, isMoney })
  return count === 0 ? null : { count, total: tidy(total, false), average: tidy(total / count, true) }
}
