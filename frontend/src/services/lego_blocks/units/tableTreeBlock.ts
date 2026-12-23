import { TABLE_DEEPEST_BLOCK } from '@/services/lego_blocks/units/dataTableRowsBlock'

// A table whose rows sit under one another, gone through whole: what a search,
// a filter and the chart look at, folded or not. Which rows stay in sight once
// some of them match is worked out here too (useTableViewBlock).

export interface TableTreeBlock<T> {
  /** Every row at any depth, each before what is under it. */
  rows: T[]
  /** For each, the number of the row it sits under; -1 for a top row. */
  parents: Int32Array
}

export function tableTreeBlock<T>(top: readonly T[], childrenOf: (row: T, open: boolean) => T[]): TableTreeBlock<T> {
  const rows: T[] = []
  const parents: number[] = []
  const add = (row: T, parent: number, depth: number) => {
    const at = rows.push(row) - 1
    parents.push(parent)
    if (depth < TABLE_DEEPEST_BLOCK) for (const child of childrenOf(row, true)) add(child, at, depth + 1)
  }
  for (const row of top) add(row, -1, 0)
  return { rows, parents: Int32Array.from(parents) }
}

/** Rows by their keys: a page may hand out what is under a row as new objects each time it is asked. */
export interface TableSightBlock {
  /** Every row that shows. */
  inSight: ReadonlySet<string>
  /** Those that only lead to a match, and are none themselves. */
  leading: ReadonlySet<string>
  /** Those with a match somewhere under them: they stand open. */
  opened: ReadonlySet<string>
}

/** What shows when these rows match: them, what leads to them, and (`withUnder`) all that is under them. */
export function tableSightBlock<T>({ rows, parents }: TableTreeBlock<T>, matched: ReadonlySet<string>, keyOf: (row: T) => string, withUnder: boolean): TableSightBlock {
  const keys = rows.map(keyOf)
  const inSight = new Set<string>()
  const leading = new Set<string>()
  const opened = new Set<string>()
  const isUnder = new Uint8Array(rows.length)
  keys.forEach((key, at) => {
    const parent = parents[at]
    const isMatch = matched.has(key)
    // A parent comes before what is under it, so its own answer is known.
    isUnder[at] = isMatch || (parent >= 0 && isUnder[parent]) ? 1 : 0
    if (isMatch || (withUnder && isUnder[at])) inSight.add(key)
    if (!isMatch) return
    for (let over = parent; over >= 0 && !opened.has(keys[over]); over = parents[over]) {
      opened.add(keys[over])
      inSight.add(keys[over])
      if (!matched.has(keys[over])) leading.add(keys[over])
    }
  })
  return { inSight, leading, opened }
}
