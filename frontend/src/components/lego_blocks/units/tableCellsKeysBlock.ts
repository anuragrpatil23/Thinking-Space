import type { KeyboardEvent } from 'react'
import type { TableCellsPartsBlock } from '@/components/lego_blocks/units/tableCellsPartsBlock'
import { moveTableSelectionBlock } from '@/services/lego_blocks/units/tableSelectionBlock'

/** The keyboard on selected cells: moving, Cmd+A, Enter, Space, and changing where cells can be changed. */
export function pressTableCellsKeyBlock({ box, store, latest }: TableCellsPartsBlock, event: KeyboardEvent) {
  if (event.target !== box.current || event.altKey) return
  const now = store.get()
  const isMeta = event.metaKey || event.ctrlKey
  const { lines: count, columns: width, isRow: holds, edits: change } = latest.current
  if (change && isMeta && event.key.toLowerCase() === 'z') {
    event.preventDefault()
    if (event.shiftKey) change.redo()
    else change.undo()
    return
  }
  if (isMeta && event.key.toLowerCase() === 'a') {
    if (!count || !width) return
    event.preventDefault()
    store.set({ line: 0, column: 0, toLine: count - 1, toColumn: width - 1 })
    return
  }
  // Nothing is selected, but a row was opened from here: the keys go on from it.
  const line = now ? null : latest.current.startsAt()
  const from = line === null ? now : { line, column: 0, toLine: line, toColumn: 0 }
  if (/^(Arrow(Up|Down|Left|Right)|Page(Up|Down))$/.test(event.key)) {
    const page = Math.max(1, Math.floor((box.current?.clientHeight ?? 400) / 40) - 1)
    const next = moveTableSelectionBlock(from, event.key, { lines: count, columns: width, isRow: holds, far: isMeta, extend: event.shiftKey, page })
    event.preventDefault()
    event.stopPropagation()
    if (!next) return
    store.set(next)
    latest.current.reveal(next.toLine, next.toColumn)
    return
  }
  if (!from || isMeta) return
  if (event.key === 'Enter') { event.preventDefault(); latest.current.onOpen(from.toLine) }
  else if (event.key === ' ') { event.preventDefault(); latest.current.onLook(from.toLine) }
  else if (!now) return
  else if (change && event.key === 'F2') { event.preventDefault(); change.start(now.toLine, now.toColumn) }
  else if (change && (event.key === 'Delete' || event.key === 'Backspace')) { event.preventDefault(); change.empty() }
  else if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); store.set(null) }
  // A letter or a figure begins the cell anew, as in a sheet.
  else if (change && event.key.length === 1 && !event.nativeEvent.isComposing && change.start(now.toLine, now.toColumn, event.key)) event.preventDefault()
}
