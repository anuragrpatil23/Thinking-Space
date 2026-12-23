import { useCallback, useEffect, useRef, useState } from 'react'
import type { DataTableColumnBlock, DataTableEditBlock } from '@/components/lego_blocks/units/ui/dataTableTypesBlock'
import { pastedCellsBlock, readTableCellBlock, tableDayWordsBlock, type TableColumnEditBlock } from '@/services/lego_blocks/units/tableEditBlock'
import { tableSelectionBoxBlock, type TableSelectionStoreBlock } from '@/services/lego_blocks/units/tableSelectionBlock'
import type { TableColumnReadBlock, TableStoredValueBlock } from '@/services/lego_blocks/units/tableValuesBlock'

interface CellChange { key: string; column: string; before: TableStoredValueBlock; value: TableStoredValueBlock }
/** How many changes can be taken back. */
const KEPT = 100

/** The cell being typed in. */
export interface TableEditingBlock { line: number; column: number; key: string; words: string; isTyped: boolean }

const cellsSaid = (count: number) => (count === 1 ? '1 cell' : `${count.toLocaleString()} cells`)
const editOf = <T,>(column: DataTableColumnBlock<T> | undefined): TableColumnEditBlock<T> | null => (column?.edit ? (column.edit === true ? {} : column.edit) : null)

/**
 * Changing the shared table's cells: typing in one, pasting a block, emptying
 * one, and taking a change back. The table keeps no value of its own: it hands
 * each change to the page, and shows what the page gives it next.
 *
 * Taking back works by the row's key and only where the cell still holds what
 * was put there: a file changed since by someone else is not written over.
 */
export function useTableEditsBlock<T>({ onEdit, store, say, columns, reads, count, rowAt, findRows, focus }: {
  /** Without it, no cell can be changed. */
  onEdit?: (edits: Array<DataTableEditBlock<T>>) => unknown
  store: TableSelectionStoreBlock
  say: (words: string) => void
  /** The columns as they stand on screen. */
  columns: ReadonlyArray<DataTableColumnBlock<T>>
  reads: ReadonlyMap<string, TableColumnReadBlock<T>>
  /** How many lines there are; a group's own line has no row. */
  count: number
  rowAt: (line: number) => { row: T; key: string } | null
  findRows: (keys: ReadonlySet<string>) => Map<string, T>
  /** Gives the keyboard back to the table. */
  focus: () => void
}) {
  const [editing, setEditing] = useState<TableEditingBlock | null>(null)
  const latest = useRef({ onEdit, columns, reads, count, rowAt, findRows })
  latest.current = { onEdit, columns, reads, count, rowAt, findRows }
  const undone = useRef<CellChange[][]>([])
  const redone = useRef<CellChange[][]>([])
  const saving = useRef<Promise<unknown>>(Promise.resolve())
  /** Whether the next rows that come are this table's own doing. */
  const isOwn = useRef(false)
  const isGone = useRef(false)
  useEffect(() => { isGone.current = false; return () => { isGone.current = true } }, [])

  const canEdit = useCallback((line: number, at: number): boolean => {
    const now = latest.current
    const edit = now.onEdit && editOf(now.columns[at])
    const found = edit && now.rowAt(line)
    return Boolean(found && edit?.when?.(found.row) !== false)
  }, [])

  const save = useCallback((changes: CellChange[], rows: ReadonlyMap<string, T>, to: 'value' | 'before', onFail: () => void) => {
    const edits = new Map<string, DataTableEditBlock<T>>()
    for (const change of changes) {
      const edit = edits.get(change.key) ?? { row: rows.get(change.key)!, values: {} }
      edit.values[change.column] = change[to]
      edits.set(change.key, edit)
    }
    isOwn.current = true
    const failed = (error: unknown) => {
      onFail()
      if (!isGone.current) say(`Not saved: ${error instanceof Error ? error.message : String(error)}`)
    }
    try {
      saving.current = Promise.resolve(latest.current.onEdit!([...edits.values()])).catch(failed)
    } catch (error) { failed(error) }
  }, [say])

  /** Puts words into cells. What fits is handed over in one go; the rest stays as it was. */
  const put = useCallback((cells: Array<{ row: T; key: string; column: DataTableColumnBlock<T>; words: string }>) => {
    const { reads: readsNow } = latest.current
    const changes: CellChange[] = []
    const rows = new Map<string, T>()
    let refused = 0
    let locked = 0
    for (const { row, key, column, words } of cells) {
      const edit = editOf(column)
      const read = readsNow.get(column.key)
      if (!edit || edit.when?.(row) === false) { locked += 1; continue }
      const value = readTableCellBlock(words, { row, edit, kind: edit.kind ?? read?.kind ?? 'text', label: column.filterLabel, formatValue: column.formatValue })
      if (value === undefined) { refused += 1; continue }
      const before = read?.stored?.(row) ?? null
      if (value === before) continue
      changes.push({ key, column: column.key, before, value })
      rows.set(key, row)
    }
    if (changes.length) {
      undone.current = [...undone.current.slice(1 - KEPT), changes]
      redone.current = []
      save(changes, rows, 'value', () => { undone.current = undone.current.filter(entry => entry !== changes) })
    }
    return { refused, locked, fitted: cells.length - refused - locked }
  }, [save])

  const start = useCallback((line: number, at: number, typed?: string): boolean => {
    if (!canEdit(line, at)) return false
    const { columns: columnsNow, reads: readsNow, rowAt: find } = latest.current
    const { row, key } = find(line)!
    const column = columnsNow[at]
    const edit = editOf(column)!
    const read = readsNow.get(column.key)
    const stored = read?.stored?.(row) ?? null
    const kind = edit.kind ?? read?.kind
    const words = edit.text ? edit.text(row) : stored === null ? '' : kind === 'date' ? tableDayWordsBlock(String(stored)) : String(stored)
    store.set({ line, column: at, toLine: line, toColumn: at })
    // A value picked from a menu is not typed.
    const isTyped = typed !== undefined && !edit.choices
    setEditing({ line, column: at, key, words: isTyped ? typed : words, isTyped })
    return true
  }, [canEdit, store])

  /** Ends typing. Left as they were, the words change nothing: a day kept with its hour keeps it. */
  const end = useCallback((words: string | null) => {
    if (!editing) return
    setEditing(null)
    focus()
    const column = latest.current.columns[editing.column]
    const row = latest.current.findRows(new Set([editing.key])).get(editing.key)
    if (words === null || !column || row === undefined || (words === editing.words && !editing.isTyped)) return
    const { refused } = put([{ row, key: editing.key, column, words }])
    if (refused) say(words.trim() === '' ? 'This cell cannot be empty. It stays as it was' : `“${words.trim().slice(0, 40)}” does not fit here. The cell stays as it was`)
  }, [editing, focus, put, say])

  const paste = useCallback((text: string) => {
    const at = store.get()
    const { columns: columnsNow, count: lines, rowAt: find } = latest.current
    if (!at || text === '') return
    const { top, bottom, left, right } = tableSelectionBoxBlock(at)
    const given = pastedCellsBlock(text)
    // One value fills every cell selected.
    const isOne = given.length === 1 && given[0].length === 1
    const width = isOne ? right - left + 1 : Math.max(...given.map(row => row.length))
    const cells: Array<{ row: T; key: string; column: DataTableColumnBlock<T>; words: string }> = []
    let from = 0
    let line = top
    let last = top
    for (; line < lines && (isOne ? line <= bottom : from < given.length); line += 1) {
      const found = find(line)
      if (!found) continue
      const words = isOne ? given[0] : given[from]
      for (let step = 0; step < width; step += 1) {
        const column = columnsNow[left + step]
        const own = isOne ? words[0] : words[step]
        if (column && own !== undefined) cells.push({ ...found, column, words: own })
      }
      from += 1
      last = line
    }
    const beyond = isOne ? 0 : given.reduce((sum, row, index) => sum + (index >= from ? row.length : Math.max(0, row.length - (columnsNow.length - left))), 0)
    const { refused, locked, fitted } = put(cells)
    store.set({ line: top, column: left, toLine: last, toColumn: Math.min(columnsNow.length - 1, left + width - 1) })
    say([
      fitted ? `Pasted ${cellsSaid(fitted)}` : 'Nothing was pasted',
      refused > 0 && `${refused.toLocaleString()} did not fit and stayed as ${refused === 1 ? 'it was' : 'they were'}`,
      locked > 0 && `${locked.toLocaleString()} cannot be changed`,
      beyond > 0 && `${beyond.toLocaleString()} fell outside the table`,
      fitted > 0 && '⌘Z undoes it',
    ].filter(Boolean).join('. '))
  }, [put, say, store])

  const empty = useCallback(() => {
    const at = store.get()
    if (!at || !latest.current.onEdit) return
    const { top, bottom, left, right } = tableSelectionBoxBlock(at)
    const cells: Array<{ row: T; key: string; column: DataTableColumnBlock<T>; words: string }> = []
    for (let line = top; line <= bottom; line += 1) {
      const found = latest.current.rowAt(line)
      if (found) for (const column of latest.current.columns.slice(left, right + 1)) cells.push({ ...found, column, words: '' })
    }
    const { refused, locked, fitted } = put(cells)
    const kept = refused + locked
    say([fitted ? `Emptied ${cellsSaid(fitted)}` : 'Nothing was emptied', kept > 0 && `${cellsSaid(kept)} cannot be empty`, fitted > 0 && '⌘Z undoes it'].filter(Boolean).join('. '))
  }, [put, say, store])

  const turnBack = useCallback(async (isRedo: boolean) => {
    const [from, to] = isRedo ? [redone, undone] : [undone, redone]
    const changes = from.current[from.current.length - 1]
    if (!changes) { say(isRedo ? 'Nothing to do again' : 'Nothing to undo'); return }
    from.current = from.current.slice(0, -1)
    // What is on its way to the file arrives first.
    await saving.current
    const { findRows: find, reads: readsNow, onEdit: canSave } = latest.current
    if (isGone.current || !canSave) return
    const rows = find(new Set(changes.map(change => change.key)))
    const kept = changes.filter((change) => {
      const row = rows.get(change.key)
      if (row === undefined) return false
      const now = readsNow.get(change.column)?.stored?.(row) ?? null
      return now === change.value || now === change.before
    })
    const left = changes.length - kept.length
    if (kept.length) {
      to.current = [...to.current, kept]
      save(kept, rows, isRedo ? 'value' : 'before', () => {
        to.current = to.current.filter(entry => entry !== kept)
        from.current = [...from.current, kept]
      })
    }
    say([
      kept.length ? `${isRedo ? 'Done again' : 'Undone'}: ${cellsSaid(kept.length)}` : 'Nothing was undone',
      left > 0 && `${cellsSaid(left)} changed since and stayed`,
    ].filter(Boolean).join('. '))
  }, [save, say])

  /** True once after a change of this table's own: the row it moved is worth following. */
  const wasOwn = useCallback(() => { const was = isOwn.current; isOwn.current = false; return was }, [])
  return { editing, canEdit, start, end, paste, empty, undo: useCallback(() => { void turnBack(false) }, [turnBack]), redo: useCallback(() => { void turnBack(true) }, [turnBack]), wasOwn }
}
