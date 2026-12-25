import { tableTreeRowsBlock, type TableTreeRowBlock } from '@/services/lego_blocks/units/dataTableRowsBlock'

// Every line a table has, in order: its groups' own lines, its rows, and what
// lies under them. A plain list of rows is read as it is asked for, so 100,000
// rows cost nothing until they come on screen.

export type TableLineBlock<T, G extends { id: string }> =
  | { kind: 'group'; group: G; open: boolean; count: number }
  | { kind: 'row'; item: TableTreeRowBlock<T>; position: number }

export interface TableLinesBlock<T, G extends { id: string }> {
  count: number
  rowCount: number
  at: (line: number) => TableLineBlock<T, G> | undefined
  /** How many lines it takes to show this many rows. */
  countFor: (rows: number) => number
}

export function tableLinesBlock<T, G extends { id: string }>({ rows, rowKey, childrenOf, rowFolds, rowStartsOpen, isFlipped, groups, groupOf, groupsFollowRows, foldGroups, groupStartsOpen }: {
  rows: T[]
  rowKey: (row: T) => string
  childrenOf?: (row: T, open: boolean) => T[]
  rowFolds?: (row: T) => boolean
  rowStartsOpen?: (row: T) => boolean
  /** Whether the person turned this group or row from how it starts. */
  isFlipped: (id: string) => boolean
  groups?: G[]
  groupOf?: (row: T) => string
  /** The groups in the order their first rows come, in place of their own. */
  groupsFollowRows: boolean
  foldGroups: boolean
  groupStartsOpen?: (id: string) => boolean
}): TableLinesBlock<T, G> {
  if (!groups && !childrenOf && !rowFolds) {
    return {
      count: rows.length,
      rowCount: rows.length,
      at: line => (line >= 0 && line < rows.length ? { kind: 'row', item: { row: rows[line], key: rowKey(rows[line]), depth: 0, folds: false, open: true }, position: line + 1 } : undefined),
      countFor: wanted => Math.min(wanted, rows.length),
    }
  }
  let position = 0
  const all: Array<TableLineBlock<T, G>> = []
  const add = (top: T[]) => {
    for (const item of tableTreeRowsBlock(top, {
      rowKey,
      childrenOf,
      folds: rowFolds,
      isOpen: (key, row) => (rowStartsOpen?.(row) ?? false) !== isFlipped(`row:${key}`),
    })) all.push({ kind: 'row', item, position: (position += 1) })
  }
  if (groups && groupOf) {
    const members = new Map<string, T[]>()
    for (const row of rows) {
      const id = groupOf(row)
      const list = members.get(id)
      if (list) list.push(row)
      else members.set(id, [row])
    }
    // A row of no group there is stands above the first heading: out of sight it would still be counted.
    const known = new Set(groups.map(group => group.id))
    add(rows.filter(row => !known.has(groupOf(row))))
    const order = groupsFollowRows ? [...members.keys()].flatMap(id => groups.find(group => group.id === id) ?? []) : groups
    for (const group of order) {
      const own = members.get(group.id)
      if (!own) continue
      const open = !foldGroups || (groupStartsOpen?.(group.id) ?? true) !== isFlipped(`group:${group.id}`)
      all.push({ kind: 'group', group, open, count: own.length })
      if (open) add(own)
    }
  } else add(rows)
  return {
    count: all.length,
    rowCount: position,
    at: line => all[line],
    countFor: (wanted) => {
      let left = wanted
      const end = all.findIndex(line => (line.kind === 'group' ? left <= 0 : left-- <= 0))
      return end < 0 ? all.length : end
    },
  }
}
