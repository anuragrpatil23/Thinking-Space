// The arithmetic behind the kit's tables (DataTableBlock, NumberGridBlock):
// what order the rows come in, which of them show, how many left columns can
// stay put, and which header cells join. Kept apart from the drawing so it can
// be tested without a page.

export type TableSortDirectionBlock = 'asc' | 'desc'
export interface TableSortBlock { key: string; direction: TableSortDirectionBlock }

/** Numbers by size, words as a person would order them; an empty value is always last. */
export function compareTableValuesBlock(a: unknown, b: unknown, direction: TableSortDirectionBlock = 'asc'): number {
  const emptyA = a === null || a === undefined || a === ''
  const emptyB = b === null || b === undefined || b === ''
  if (emptyA || emptyB) return emptyA === emptyB ? 0 : emptyA ? 1 : -1
  const order = typeof a === 'number' && typeof b === 'number'
    ? a - b
    : String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' })
  return direction === 'asc' ? order : -order
}

const words = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })
/** Letters, digits and spaces only: these sort the same by their characters, many times faster than by the language's rules. */
const PLAIN = /^[A-Za-z0-9 ]*$/

/**
 * A number for each value that stands for its place in the order, equal for
 * values that tie, `NaN` for an empty one. The slow part of a sort, done once
 * per change: each different word is compared, not each row.
 */
export function tableSortKeysBlock(values: readonly unknown[]): Float64Array {
  const keys = new Float64Array(values.length)
  const isEmpty = (value: unknown) => value === null || value === undefined || value === '' || Number.isNaN(value)
  if (values.every(value => typeof value === 'number' || isEmpty(value))) {
    values.forEach((value, at) => { keys[at] = isEmpty(value) ? NaN : value as number })
    return keys
  }
  const place = new Map<string, number>()
  // Words are compared by the figures in them, which know no minus and no decimals: such amounts go by size, before the words.
  const isAmount = (value: unknown): value is number => typeof value === 'number' && !isEmpty(value)
  const hasAmounts = values.some(value => isAmount(value) && (value < 0 || !Number.isInteger(value)))
  if (hasAmounts) [...new Set(values.filter(isAmount))].sort((a, b) => a - b).forEach((value, at) => place.set(String(value), at))
  const first = place.size
  const different = new Set<string>()
  for (const value of values) if (!isEmpty(value) && !place.has(String(value))) different.add(String(value))
  const list = [...different]
  if (list.every(word => PLAIN.test(word))) {
    const plain = list.map(word => ({ word, by: word.toLowerCase().replace(/\d+/g, digits => digits.replace(/^0+(?=\d)/, '').padStart(20, '0')) }))
    plain.sort((a, b) => (a.by < b.by ? -1 : a.by > b.by ? 1 : 0))
    let at = first
    plain.forEach((entry, index) => { if (index > 0 && plain[index - 1].by !== entry.by) at += 1; place.set(entry.word, at) })
  } else {
    list.sort(words.compare)
    let at = first
    list.forEach((word, index) => { if (index > 0 && words.compare(list[index - 1], word) !== 0) at += 1; place.set(word, at) })
  }
  values.forEach((value, at) => { keys[at] = isEmpty(value) ? NaN : place.get(String(value))! })
  return keys
}

/** Rows that tie keep the order they came in, whichever way the column is sorted; empty ones are last. */
export function orderTableRowsBlock<T>(rows: readonly T[], keys: Float64Array, direction: TableSortDirectionBlock): T[] {
  const order = new Uint32Array(rows.length)
  for (let at = 0; at < order.length; at += 1) order[at] = at
  const way = direction === 'asc' ? 1 : -1
  order.sort((a, b) => {
    const left = keys[a]
    const right = keys[b]
    if (left === right) return a - b
    const isLeftEmpty = left !== left
    const isRightEmpty = right !== right
    if (isLeftEmpty || isRightEmpty) return isLeftEmpty && isRightEmpty ? a - b : isLeftEmpty ? 1 : -1
    return left < right ? -way : way
  })
  return Array.from(order, at => rows[at])
}

export function sortTableRowsBlock<T>(rows: T[], valueOf: (row: T) => unknown, direction: TableSortDirectionBlock): T[] {
  return orderTableRowsBlock(rows, tableSortKeysBlock(rows.map(valueOf)), direction)
}

/**
 * A click on a header: the way it starts, then the other way, then back to the
 * order the rows came in.
 */
export function nextTableSortBlock(current: TableSortBlock | null, key: string, first: TableSortDirectionBlock = 'asc'): TableSortBlock | null {
  if (!current || current.key !== key) return { key, direction: first }
  if (current.direction === first) return { key, direction: first === 'asc' ? 'desc' : 'asc' }
  return null
}

export interface TableTreeRowBlock<T> {
  row: T
  key: string
  /** 0 for a row of the table itself, 1 for what sits under it, and so on. */
  depth: number
  /** Whether this row can be folded and unfolded. */
  folds: boolean
  open: boolean
}

// Deep enough for any real nesting; a row that (wrongly) sits under itself stops here.
export const TABLE_DEEPEST_BLOCK = 8

/**
 * The rows with what sits under each one after it, as deep as it goes.
 */
export function tableTreeRowsBlock<T>(rows: T[], {
  rowKey,
  childrenOf,
  folds = () => false,
  isOpen = () => true,
}: {
  rowKey: (row: T) => string
  childrenOf?: (row: T, open: boolean) => T[]
  folds?: (row: T) => boolean
  isOpen?: (key: string, row: T) => boolean
}): Array<TableTreeRowBlock<T>> {
  const out: Array<TableTreeRowBlock<T>> = []
  const add = (row: T, depth: number) => {
    const key = rowKey(row)
    const canFold = folds(row)
    const open = !canFold || isOpen(key, row)
    out.push({ row, key, depth, folds: canFold, open })
    if (depth >= TABLE_DEEPEST_BLOCK) return
    for (const child of childrenOf?.(row, open) ?? []) add(child, depth + 1)
  }
  for (const row of rows) add(row, 0)
  return out
}

/**
 * How many of the left columns stay put while the table scrolls sideways, and
 * where each one sits: as many as asked for, so long as they leave at least
 * half the width for the rest (a quarter where the person chose them). The first one always stays.
 */
export function pinnedColumnLeftsBlock(widths: number[], boxWidth: number, isOwn = false): number[] {
  const lefts: number[] = []
  let left = 0
  for (const width of widths) {
    if (lefts.length > 0 && left + width > boxWidth * (isOwn ? 0.75 : 0.5)) break
    lefts.push(left)
    left += width
  }
  return lefts
}

export interface HeaderSpanBlock { at: number; span: number; key: string; startsBlock: boolean }

/**
 * Header cells of one level, joined where neighbours share it and every level
 * above it ("Model A" over its three columns). `paths` is each column's names,
 * outermost first.
 */
export function headerSpansBlock(paths: string[][], level: number): HeaderSpanBlock[] {
  const same = (a: string[], b: string[]) => a.slice(0, level + 1).every((value, at) => value === b[at])
  const out: HeaderSpanBlock[] = []
  paths.forEach((path, at) => {
    const last = out[out.length - 1]
    if (last && same(path, paths[last.at])) last.span += 1
    else out.push({ at, span: 1, key: path.slice(0, level + 1).join('\n'), startsBlock: startsColumnBlock(paths, at) })
  })
  return out
}

/** Whether a column begins a new run of its outermost heading, so a line can set the runs apart. */
export function startsColumnBlock(paths: string[][], at: number): boolean {
  return at > 0 && (paths[at]?.length ?? 0) > 0 && paths[at][0] !== paths[at - 1][0]
}
