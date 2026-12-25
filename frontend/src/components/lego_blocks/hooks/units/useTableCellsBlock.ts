import { useEffect, useMemo, useRef, useState, type ClipboardEvent, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type RefObject } from 'react'
import { createTableCellsCopyBlock } from '@/components/lego_blocks/units/tableCellsCopyBlock'
import { dragTableCellsBlock } from '@/components/lego_blocks/units/tableCellsDragBlock'
import { pressTableCellsKeyBlock } from '@/components/lego_blocks/units/tableCellsKeysBlock'
import { tableCellAtBlock, tableHasKeyboardBlock, type TableCellEditsBlock, type TableCellsNowBlock } from '@/components/lego_blocks/units/tableCellsPartsBlock'
import { ownPressInCellBlock } from '@/components/lego_blocks/units/tableCellPressBlock'
import { createTableSelectionStoreBlock, isInTableSelectionBlock, type TableSelectionBlock, type TableSelectionStoreBlock } from '@/services/lego_blocks/units/tableSelectionBlock'
import type { TableStoredValueBlock } from '@/services/lego_blocks/units/tableValuesBlock'

/** On a Mac a click with the control key is a right-click; elsewhere it is what Cmd is there. */
const isMac = () => /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)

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
  /** Selects one cell unless it is in the block already (a right-click); says whether it did. */
  pick: (line: number, column: number) => boolean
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

/** How long a line in the bar stands by itself. */
const SAID_MS = 8_000

/**
 * Selecting cells: a press and a drag, Shift, the arrow keys, Cmd+A; and what a
 * selection is for: copying, Enter to open the row, Space for a quick look.
 * It changes no state of the table's: the store tells the rectangle and the bar.
 */
export function useTableCellsBlock({ enabled, box, lines, columns, isRow, valuesAt, headings, onOpen, onLook, reveal, startsAt, edits, inText = false }: {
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
  /** Where the keyboard is while nothing is selected: the line of the row last opened. */
  startsAt: () => number | null
  /** Given when cells can be changed. */
  edits?: TableCellEditsBlock
}): TableCellsBlock {
  const [store] = useState(createTableSelectionStoreBlock)
  const [said, setSaid] = useState('')
  const latest = useRef<TableCellsNowBlock>({ lines, columns, isRow, valuesAt, headings, onOpen, onLook, reveal, startsAt, edits })
  latest.current = { lines, columns, isRow, valuesAt, headings, onOpen, onLook, reveal, startsAt, edits }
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
      if (box.current?.contains(event.target) || (event.target.closest('[data-ltm-popover], [data-table-bar], [data-table-tools]') && !event.target.closest('[data-table-extra]'))) return
      store.set(null)
    }
    window.addEventListener('pointerdown', onDown, true)
    return () => window.removeEventListener('pointerdown', onDown, true)
  }, [enabled, store, box])

  const cells = useMemo((): Omit<TableCellsBlock, 'said'> => {
    const parts = { box, store, latest }
    // `taken`: the press did its work on the way down, and the click that follows opens nothing.
    const press = { dragged: false, taken: false }
    const cellAt: TableCellsBlock['cellAt'] = target => tableCellAtBlock(box, target)
    const { copy, onCopy } = createTableCellsCopyBlock(parts, setSaid)

    return {
      store,
      say: setSaid,
      follow: (next) => { isFollowing.current = true; store.set(next); isFollowing.current = false },
      copy,
      cellAt,
      pick: (line, column) => {
        const at = store.get()
        if (at && isInTableSelectionBlock(at, line, column)) return false
        store.set({ line, column, toLine: line, toColumn: column })
        return true
      },
      handlers: {
        onPointerDown: (event) => {
          press.dragged = false
          press.taken = false
          if (!enabled || event.button !== 0 || !(event.target instanceof Element)) return
          const at = cellAt(event.target)
          if (!at) return
          const own = ownPressInCellBlock(event.target, at.cell)
          if (own && own !== at.cell) return
          // The menu that follows is for what is selected, or takes this cell.
          if (event.ctrlKey && isMac()) return
          const now = store.get()
          const one = { line: at.line, column: at.column, toLine: at.line, toColumn: at.column }
          const opens = at.cell.dataset.opens !== undefined
          if (event.shiftKey && now) { event.preventDefault(); store.set({ ...now, toLine: at.line, toColumn: at.column }); press.taken = true }
          else if (inText) store.set(null)
          else if (event.metaKey || event.ctrlKey || event.shiftKey) { store.set(one); press.taken = true }
          else if (!opens && !own) store.set(one)
          else if (now) {
            // A press beside a block lets it go, and only the next one opens; one cell is no work to lose, so there it opens at once.
            press.taken = opens && (now.line !== now.toLine || now.column !== now.toColumn)
            store.set(null)
          }
          if (!inText || press.taken) box.current?.focus({ preventScroll: true })
          // A finger scrolls; it does not drag a block.
          if (event.pointerType !== 'touch') dragTableCellsBlock(parts, { line: at.line, column: at.column, x: event.clientX, y: event.clientY }, press, inText)
        },
        // The click that ends a drag, or a press that selected, is not a click on the row.
        onClickCapture: (event) => {
          if (!press.dragged && !press.taken) return
          press.dragged = false
          press.taken = false
          event.preventDefault()
          event.stopPropagation()
        },
        onDoubleClick: (event) => {
          if (!enabled || !(event.target instanceof Element)) return
          const at = cellAt(event.target)
          // A cell that opens its row did so with the first click.
          if (at && !ownPressInCellBlock(event.target, at.cell) && at.cell.dataset.opens === undefined && !latest.current.edits?.start(at.line, at.column)) latest.current.onOpen(at.line)
        },
        onKeyDown: (event) => { if (enabled) pressTableCellsKeyBlock(parts, event) },
        onPaste: (event) => {
          if (!enabled || !latest.current.edits || !tableHasKeyboardBlock(box, event.target) || !store.get()) return
          event.preventDefault()
          latest.current.edits.paste(event.clipboardData.getData('text/plain'))
        },
        onCopy: (event) => { if (enabled) onCopy(event) },
      },
    }
  }, [enabled, store, box, inText])
  return { ...cells, said }
}
