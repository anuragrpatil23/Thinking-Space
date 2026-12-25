import type { RefObject } from 'react'
import type { TableSelectionStoreBlock } from '@/services/lego_blocks/units/tableSelectionBlock'
import type { TableStoredValueBlock } from '@/services/lego_blocks/units/tableValuesBlock'

/** What can be done to cells in a table that lets them be changed. */
export interface TableCellEditsBlock {
  /** Opens a cell for typing, with what was typed already; false where it cannot be changed. */
  start: (line: number, column: number, typed?: string) => boolean
  paste: (text: string) => void
  empty: () => void
  undo: () => void
  redo: () => void
}

/** What the table says of itself now; read when it is needed, so nothing is made anew with each drawing. */
export interface TableCellsNowBlock {
  lines: number
  columns: number
  isRow: (line: number) => boolean
  valuesAt: (line: number, left: number, right: number) => TableStoredValueBlock[] | null
  headings: string[]
  onOpen: (line: number) => void
  onLook: (line: number) => void
  reveal: (line: number, column: number) => void
  startsAt: () => number | null
  edits?: TableCellEditsBlock
}

/** What the parts of the selecting share: the box that scrolls, the selection, and the table as it is now. */
export interface TableCellsPartsBlock {
  box: RefObject<HTMLElement | null>
  store: TableSelectionStoreBlock
  latest: { readonly current: TableCellsNowBlock }
}

/** The line and column a pointer is on, from the cell's own marks. */
export function tableCellAtBlock(box: RefObject<HTMLElement | null>, target: EventTarget | null): { line: number; column: number; cell: HTMLTableCellElement } | null {
    const cell = target instanceof Element ? target.closest<HTMLTableCellElement>('td[data-col]') : null
    const row = cell?.closest<HTMLElement>('tr[data-line]')
    return cell && row && box.current?.contains(cell) ? { line: Number(row.dataset.line), column: Number(cell.dataset.col), cell } : null
}

// A copy and a paste come from where the page's caret last was, which may be something inside the box that has the keyboard.
export const tableHasKeyboardBlock = (box: RefObject<HTMLElement | null>, target: EventTarget): boolean => target === box.current || document.activeElement === box.current
