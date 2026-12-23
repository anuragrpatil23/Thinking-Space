import { useEffect, useMemo, useRef, useState, type ClipboardEvent, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type RefObject } from 'react'
import { copiedTableBlock, copiedTableTextInTurnsBlock, TABLE_COPY_AT_ONCE_BLOCK } from '@/services/lego_blocks/units/tableCopyBlock'
import { createTableSelectionStoreBlock, isInTableSelectionBlock, moveTableSelectionBlock, tableSelectionBoxBlock, type TableSelectionBlock, type TableSelectionStoreBlock } from '@/services/lego_blocks/units/tableSelectionBlock'
import type { TableStoredValueBlock } from '@/services/lego_blocks/units/tableValuesBlock'

/** What lies in a cell and answers a press itself. */
const OWN_PRESS = 'button, a, input, select, textarea, label, [role="button"], [contenteditable="true"], [data-own-press]'

/** One selection at a time in the whole window: Cmd+C has one meaning. */
let selecting: TableSelectionStoreBlock | null = null

export interface TableCellsBlock {
  store: TableSelectionStoreBlock
  /** What a copy is doing, for the bar: "Copied 12 cells". */
  said: string
  /** Says what came of something, in the bar; gone with the next selection, or after a while. */
  say: (words: string) => void
  /** Moves the selection along with its rows, keeping what was said. */
  follow: (next: TableSelectionBlock | null) => void
  copy: (withHeadings: boolean) => void
  /** Selects one cell unless it is in the block already (a right-click). */
  pick: (line: number, column: number) => void
  /** The line and column a pointer is on, from the cell's own marks. */
  cellAt: (target: EventTarget | null) => { line: number; column: number; cell: HTMLTableCellElement } | null
  /** For the box that scrolls. */
  handlers: {
    onPointerDown: (event: ReactPointerEvent) => void
    onClickCapture: (event: React.MouseEvent) => void
    onDoubleClick: (event: React.MouseEvent) => void
    onKeyDown: (event: KeyboardEvent) => void
    onCopy: (event: ClipboardEvent) => void
    onPaste: (event: ClipboardEvent) => void
  }
}

/** What can be done to cells in a table that lets them be changed. */
export interface TableCellEditsBlock {
  /** Opens a cell for typing, with what was typed already; false where it cannot be changed. */
  start: (line: number, column: number, typed?: string) => boolean
  paste: (text: string) => void
  empty: () => void
  undo: () => void
  redo: () => void
}

/** How long a line in the bar stands by itself. */
const SAID_MS = 8_000

/**
 * Selecting cells: a press and a drag, Shift, the arrow keys, Cmd+A; and what a
 * selection is for: copying, Enter to open the row, Space for a quick look.
 * It changes no state of the table's: the store tells the rectangle and the bar.
 */
export function useTableCellsBlock({ enabled, box, lines, columns, isRow, valuesAt, headings, onOpen, onLook, reveal, edits, inText = false }: {
  enabled: boolean
  /** The cells are part of a text: a press leaves its words to be selected, and only a drag into another cell selects cells. */
  inText?: boolean
  /** The box the table scrolls in; it holds the keyboard's focus. */
  box: RefObject<HTMLElement | null>
  lines: number
  columns: number
  isRow: (line: number) => boolean
  /** The stored values of one line, from one column to another; `null` for a line without cells. */
  valuesAt: (line: number, left: number, right: number) => TableStoredValueBlock[] | null
  headings: string[]
  /** Opens (or folds) a line. */
  onOpen: (line: number) => void
  /** Space: the quick look at a line, or closing it. */
  onLook: (line: number) => void
  /** Brings a cell into view, drawn or not. */
  reveal: (line: number, column: number) => void
  /** Given when cells can be changed. */
  edits?: TableCellEditsBlock
}): TableCellsBlock {
  const [store] = useState(createTableSelectionStoreBlock)
  const [said, setSaid] = useState('')
  const latest = useRef({ lines, columns, isRow, valuesAt, headings, onOpen, onLook, reveal, edits })
  latest.current = { lines, columns, isRow, valuesAt, headings, onOpen, onLook, reveal, edits }
  const isFollowing = useRef(false)
  useEffect(() => {
    if (!said) return
    const timer = window.setTimeout(() => setSaid(''), SAID_MS)
    return () => window.clearTimeout(timer)
  }, [said])

  useEffect(() => store.subscribe(() => {
    if (!isFollowing.current) setSaid(before => (before ? '' : before))
    box.current?.toggleAttribute('data-selecting', store.get() !== null)
    if (!store.get()) return
    if (selecting && selecting !== store) selecting.set(null)
    selecting = store
  }), [store, box])
  useEffect(() => () => { if (selecting === store) selecting = null }, [store])

  // A press anywhere else ends it, as in a list of files; the bar and menus are part of the table.
  useEffect(() => {
    if (!enabled) { store.set(null); return }
    const onDown = (event: PointerEvent) => {
      if (!store.get() || !(event.target instanceof Element)) return
      if (box.current?.contains(event.target) || event.target.closest('[data-ltm-popover], [data-table-bar], [data-table-tools]')) return
      store.set(null)
    }
    window.addEventListener('pointerdown', onDown, true)
    return () => window.removeEventListener('pointerdown', onDown, true)
  }, [enabled, store, box])

  const cells = useMemo((): Omit<TableCellsBlock, 'said'> => {
    const cellAt: TableCellsBlock['cellAt'] = (target) => {
      const cell = target instanceof Element ? target.closest<HTMLTableCellElement>('td[data-col]') : null
      const row = cell?.closest<HTMLElement>('tr[data-line]')
      return cell && row && box.current?.contains(cell) ? { line: Number(row.dataset.line), column: Number(cell.dataset.col), cell } : null
    }
    // A copy and a paste come from where the page's caret last was, which may be something inside the box that has the keyboard.
    const hasKeyboard = (target: EventTarget) => target === box.current || document.activeElement === box.current
    const block = () => {
      const at = store.get()
      return at && tableSelectionBoxBlock(at)
    }
    const read = (withHeadings: boolean) => {
      const { top, bottom, left, right } = block()!
      const rows: TableStoredValueBlock[][] = withHeadings ? [latest.current.headings.slice(left, right + 1)] : []
      for (let line = top; line <= bottom; line += 1) {
        const values = latest.current.valuesAt(line, left, right)
        if (values) rows.push(values)
      }
      return rows
    }
    const sizeOf = () => {
      const at = block()
      return at ? (at.bottom - at.top + 1) * (at.right - at.left + 1) : 0
    }
    const say = (count: number) => {
      setSaid(count === 1 ? 'Copied 1 cell' : `Copied ${count.toLocaleString()} cells`)
      // Once, so that the eye sees what was taken.
      box.current?.querySelectorAll('[data-table-block]').forEach(mark => mark.animate?.({ opacity: [1, 0.35, 1] }, { duration: 260 }))
    }
    const cellsIn = (rows: TableStoredValueBlock[][], withHeadings: boolean) => rows.slice(withHeadings ? 1 : 0).reduce((sum, row) => sum + row.length, 0)
    /** A block too large to build in one go: text only, in turns. */
    const copyInTurns = (withHeadings: boolean) => {
      const { top, bottom, left, right } = block()!
      const { valuesAt: valuesNow, headings: names } = latest.current
      setSaid('Copying…')
      let count = 0
      copiedTableTextInTurnsBlock(bottom - top + 1, (at) => {
        const values = valuesNow(top + at, left, right)
        count += values?.length ?? 0
        return values
      }).then(text => navigator.clipboard.writeText(withHeadings ? `${names.slice(left, right + 1).join('\t')}\n${text}` : text))
        .then(() => say(count), () => setSaid('That could not be copied. Select fewer cells and try again.'))
    }
    const copy = (withHeadings: boolean) => {
      if (!block()) return
      if (sizeOf() > TABLE_COPY_AT_ONCE_BLOCK) { copyInTurns(withHeadings); return }
      const rows = read(withHeadings)
      const { text, html } = copiedTableBlock(rows)
      const written = typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write
        ? navigator.clipboard.writeText(text)
        : navigator.clipboard.write([new ClipboardItem({ 'text/plain': new Blob([text], { type: 'text/plain' }), 'text/html': new Blob([html], { type: 'text/html' }) })])
      written.then(() => say(cellsIn(rows, withHeadings)), () => setSaid('That could not be copied. Press ⌘C.'))
    }

    // While the pointer is down and beyond the box's edge, the table goes on
    // scrolling and the block with it. Runs only then (docs/contracts/ENERGY.md).
    let dragged = false
    const drag = (start: { line: number; column: number }) => {
      const pointer = { x: 0, y: 0 }
      let frame = 0
      const to = (target: Element | null) => {
        const at = cellAt(target)
        if (!at || (!dragged && at.line === start.line && at.column === start.column)) return
        if (inText) {
          if (!dragged) box.current?.focus({ preventScroll: true })
          window.getSelection()?.removeAllRanges()
        }
        dragged = true
        store.set({ ...start, toLine: at.line, toColumn: at.column })
      }
      const pull = () => {
        frame = 0
        const edge = box.current
        if (!edge || !dragged) return
        const seen = edge.getBoundingClientRect()
        const beyond = (at: number, low: number, high: number) => (at > high - 12 ? at - high + 12 : at < low + 12 ? at - low - 12 : 0)
        const down = beyond(pointer.y, Math.max(seen.top, 0), Math.min(seen.bottom, window.innerHeight))
        const along = beyond(pointer.x, seen.left, seen.right)
        if (!down && !along) return
        edge.scrollBy(Math.max(-40, Math.min(40, along)), Math.max(-40, Math.min(40, down)))
        to(document.elementFromPoint(Math.max(seen.left + 4, Math.min(seen.right - 4, pointer.x)), Math.max(seen.top + 4, Math.min(seen.bottom - 4, pointer.y))))
        frame = requestAnimationFrame(pull)
      }
      const onMove = (event: PointerEvent) => {
        pointer.x = event.clientX
        pointer.y = event.clientY
        to(event.target instanceof Element ? event.target : null)
        if (!frame) frame = requestAnimationFrame(pull)
      }
      const onUp = () => {
        if (frame) cancelAnimationFrame(frame)
        window.removeEventListener('pointermove', onMove)
        window.removeEventListener('pointerup', onUp)
        window.removeEventListener('pointercancel', onUp)
      }
      window.addEventListener('pointermove', onMove)
      window.addEventListener('pointerup', onUp)
      window.addEventListener('pointercancel', onUp)
    }

    return {
      store,
      say: setSaid,
      follow: (next) => { isFollowing.current = true; store.set(next); isFollowing.current = false },
      copy,
      cellAt,
      pick: (line, column) => {
        const at = store.get()
        if (!at || !isInTableSelectionBlock(at, line, column)) store.set({ line, column, toLine: line, toColumn: column })
      },
      handlers: {
        onPointerDown: (event) => {
          dragged = false
          if (!enabled || event.button !== 0 || !(event.target instanceof Element) || event.target.closest(OWN_PRESS)) return
          const at = cellAt(event.target)
          if (!at) return
          const now = store.get()
          // On a Mac this is the right-click: the menu that follows is for what is selected.
          if (event.ctrlKey && now && isInTableSelectionBlock(now, at.line, at.column)) return
          if (event.shiftKey && now) { event.preventDefault(); store.set({ ...now, toLine: at.line, toColumn: at.column }); dragged = true }
          // A press on the name opens the row when it is let go there; only a drag from it selects.
          else if (inText) store.set(null)
          else if (at.cell.dataset.opens === undefined) store.set({ line: at.line, column: at.column, toLine: at.line, toColumn: at.column })
          if (!inText || dragged) box.current?.focus({ preventScroll: true })
          // A finger scrolls; it does not drag a block.
          if (event.pointerType !== 'touch') drag({ line: at.line, column: at.column })
        },
        // The click that ends a drag is not a click on the row.
        onClickCapture: (event) => {
          if (!dragged) return
          dragged = false
          event.preventDefault()
          event.stopPropagation()
        },
        onDoubleClick: (event) => {
          if (!enabled || !(event.target instanceof Element) || event.target.closest(OWN_PRESS)) return
          const at = cellAt(event.target)
          if (at && at.cell.dataset.opens === undefined && !latest.current.edits?.start(at.line, at.column)) latest.current.onOpen(at.line)
        },
        onKeyDown: (event) => {
          if (!enabled || event.target !== box.current || event.altKey) return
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
          if (/^(Arrow(Up|Down|Left|Right)|Page(Up|Down))$/.test(event.key)) {
            const page = Math.max(1, Math.floor((box.current?.clientHeight ?? 400) / 40) - 1)
            const next = moveTableSelectionBlock(now, event.key, { lines: count, columns: width, isRow: holds, far: isMeta, extend: event.shiftKey, page })
            event.preventDefault()
            event.stopPropagation()
            if (!next) return
            store.set(next)
            latest.current.reveal(next.toLine, next.toColumn)
            return
          }
          if (!now || isMeta) return
          if (event.key === 'Enter') { event.preventDefault(); latest.current.onOpen(now.toLine) }
          else if (change && event.key === 'F2') { event.preventDefault(); change.start(now.toLine, now.toColumn) }
          else if (change && (event.key === 'Delete' || event.key === 'Backspace')) { event.preventDefault(); change.empty() }
          else if (event.key === ' ') { event.preventDefault(); latest.current.onLook(now.toLine) }
          else if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); store.set(null) }
          // A letter or a figure begins the cell anew, as in a sheet.
          else if (change && event.key.length === 1 && !event.nativeEvent.isComposing && change.start(now.toLine, now.toColumn, event.key)) event.preventDefault()
        },
        onPaste: (event) => {
          if (!enabled || !latest.current.edits || !hasKeyboard(event.target) || !block()) return
          event.preventDefault()
          latest.current.edits.paste(event.clipboardData.getData('text/plain'))
        },
        onCopy: (event) => {
          if (!enabled || !hasKeyboard(event.target) || !block()) return
          event.preventDefault()
          if (sizeOf() > TABLE_COPY_AT_ONCE_BLOCK) { copyInTurns(false); return }
          const rows = read(false)
          const { text, html } = copiedTableBlock(rows)
          event.clipboardData.setData('text/plain', text)
          event.clipboardData.setData('text/html', html)
          say(cellsIn(rows, false))
        },
      },
    }
  }, [enabled, store, box, inText])
  return { ...cells, said }
}
