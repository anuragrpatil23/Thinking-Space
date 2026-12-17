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

/** Rows that tie keep the order they came in, whichever way the column is sorted. */
export function sortTableRowsBlock<T>(rows: T[], valueOf: (row: T) => unknown, direction: TableSortDirectionBlock): T[] {
  return rows
    .map((row, index) => ({ row, index, value: valueOf(row) }))
    .sort((a, b) => compareTableValuesBlock(a.value, b.value, direction) || a.index - b.index)
    .map(entry => entry.row)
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
const DEEPEST = 8

/**
 * The rows with what sits under each one after it, as deep as it goes. Only
 * the top rows are ever sorted: what is under a row keeps its own order.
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
    if (depth >= DEEPEST) return
    for (const child of childrenOf?.(row, open) ?? []) add(child, depth + 1)
  }
  for (const row of rows) add(row, 0)
  return out
}

/**
 * How many of the left columns stay put while the table scrolls sideways, and
 * where each one sits: as many as asked for, so long as they leave at least
 * half the width for the rest. The first one always stays.
 */
export function pinnedColumnLeftsBlock(widths: number[], boxWidth: number): number[] {
  const lefts: number[] = []
  let left = 0
  for (const width of widths) {
    if (lefts.length > 0 && left + width > boxWidth / 2) break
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
