// The cells selected in a table: a block from one corner to another, by line
// (as the table shows them now) and by column. Kept outside React's state: a
// drag over 500 rows moves one rectangle and draws no row (DataTableBlock).

export interface TableSelectionBlock {
  /** Where it began, and where it was drawn to: the cell the arrow keys move. */
  line: number
  column: number
  toLine: number
  toColumn: number
}

export interface TableSelectionBoxBlock { top: number; bottom: number; left: number; right: number }

export function tableSelectionBoxBlock(at: TableSelectionBlock): TableSelectionBoxBlock {
  return {
    top: Math.min(at.line, at.toLine),
    bottom: Math.max(at.line, at.toLine),
    left: Math.min(at.column, at.toColumn),
    right: Math.max(at.column, at.toColumn),
  }
}

export const isInTableSelectionBlock = (at: TableSelectionBlock, line: number, column: number): boolean => {
  const box = tableSelectionBoxBlock(at)
  return line >= box.top && line <= box.bottom && column >= box.left && column <= box.right
}

/**
 * The selection after an arrow key. `far` goes to the end (Cmd), `extend` keeps
 * where it began (Shift). `isRow` says which lines hold cells: a group's own
 * line is stepped over.
 */
export function moveTableSelectionBlock(at: TableSelectionBlock | null, key: string, { lines, columns, isRow, far = false, extend = false, page = 0 }: {
  lines: number
  columns: number
  isRow: (line: number) => boolean
  far?: boolean
  extend?: boolean
  /** How many lines Page Up and Page Down go. */
  page?: number
}): TableSelectionBlock | null {
  const step = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1], PageUp: [-page, 0], PageDown: [page, 0] }[key]
  if (!step || columns === 0) return at
  /** The nearest line with cells from here, looking one way and then the other. */
  const settle = (line: number, way: number) => {
    const from = Math.max(0, Math.min(lines - 1, line))
    for (const direction of [way || 1, -(way || 1)]) {
      for (let next = from; next >= 0 && next < lines; next += direction) if (isRow(next)) return next
    }
    return -1
  }
  if (!at) {
    const line = settle(0, 1)
    return line < 0 ? null : { line, column: 0, toLine: line, toColumn: 0 }
  }
  const [down, along] = step
  const wanted = far && down !== 0 ? (down > 0 ? lines - 1 : 0) : at.toLine + down
  const toLine = down === 0 ? at.toLine : settle(wanted, far ? -Math.sign(down) : Math.sign(down))
  const toColumn = Math.max(0, Math.min(columns - 1, far && along !== 0 ? (along > 0 ? columns - 1 : 0) : at.toColumn + along))
  if (toLine < 0) return at
  return extend ? { ...at, toLine, toColumn } : { line: toLine, column: toColumn, toLine, toColumn }
}

/**
 * The selection after its rows came anew (a save, a file read again): the same
 * when its first and last line hold the same rows, one row's cells wherever
 * that row now is, and none when the block fell apart.
 */
export function followTableSelectionBlock(at: TableSelectionBlock, wasAt: (line: number) => string | undefined, nowAt: (line: number) => string | undefined, lines: number): TableSelectionBlock | null {
  const [from, to] = [wasAt(at.line), wasAt(at.toLine)]
  if (from === undefined || to === undefined) return null
  if (nowAt(at.line) === from && nowAt(at.toLine) === to) return at
  if (at.line !== at.toLine) return null
  for (let line = 0; line < lines; line += 1) if (nowAt(line) === from) return { ...at, line, toLine: line }
  return null
}

export interface TableSelectionStoreBlock {
  get: () => TableSelectionBlock | null
  set: (next: TableSelectionBlock | null) => void
  subscribe: (listener: () => void) => () => void
}

export function createTableSelectionStoreBlock(): TableSelectionStoreBlock {
  let now: TableSelectionBlock | null = null
  const listeners = new Set<() => void>()
  return {
    get: () => now,
    set: (next) => {
      if (next === now || (next && now && next.line === now.line && next.column === now.column && next.toLine === now.toLine && next.toColumn === now.toColumn)) return
      now = next
      listeners.forEach(listener => listener())
    },
    subscribe: (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}
