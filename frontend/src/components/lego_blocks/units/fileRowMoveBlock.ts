export interface FileRowBlock { path: string; isOpen?: boolean }

/** What a key does in a list of files, as in Finder's: to another row, a folder folded or unfolded, or out of the folder. */
export type FileRowMoveBlock = { to: number } | 'fold' | 'out' | null

const KEYS = new Set(['ArrowDown', 'ArrowUp', 'ArrowRight', 'ArrowLeft', 'Home', 'End'])
export const isFileRowKeyBlock = (key: string): boolean => KEYS.has(key)

/** `isOpen` of a row is undefined for a file, and for a folder that cannot be folded. Null: the key does nothing there. */
export function fileRowMoveBlock(key: string, rows: readonly FileRowBlock[], at: number): FileRowMoveBlock {
  const row = rows[at]
  const to = (index: number) => (rows[index] ? { to: index } : null)
  if (!row) return null
  if (key === 'ArrowDown') return to(at + 1)
  if (key === 'ArrowUp') return to(at - 1)
  if (key === 'Home') return to(0)
  if (key === 'End') return to(rows.length - 1)
  if (key === 'ArrowRight') {
    if (row.isOpen === false) return 'fold'
    return row.isOpen && rows[at + 1]?.path.startsWith(`${row.path}/`) ? to(at + 1) : null
  }
  if (key !== 'ArrowLeft') return null
  if (row.isOpen) return 'fold'
  // Only a row above it: the same file can stand in a second list
  const folder = row.path.slice(0, Math.max(0, row.path.lastIndexOf('/')))
  const above = rows.slice(0, at).map(one => one.path).lastIndexOf(folder)
  return above >= 0 ? to(above) : 'out'
}
