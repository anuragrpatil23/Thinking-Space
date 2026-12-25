import type { MouseEvent } from 'react'
import type { DataTableColumnBlock } from '@/components/lego_blocks/units/ui/dataTableTypesBlock'

/** What lies in a cell and answers a press itself. The words a screen reader presses for the row are not that. */
const OWN_PRESS = 'button, a, input, select, textarea, label, [role="button"]:not([data-row-name]), [contenteditable="true"], [data-own-press]'

/** What answers a press on `target`, within its cell; the cell itself where the column says what a press does. */
export function ownPressInCellBlock(target: Element, cell: Element): Element | null {
  const own = target.closest(OWN_PRESS)
  return own && cell.contains(own) ? own : null
}

/** Whether this column's cell can be changed in this row, in a table that lets cells be changed. */
export const isTableCellChangedBlock = <T,>({ edit }: DataTableColumnBlock<T>, row: T): boolean => Boolean(edit) && (edit === true || edit?.when?.(row) !== false)

/** As long as the second click of a double-click may take. */
const DOUBLE_MS = 500
/** It lands where the first did. */
const NEAR_PX = 6

/** The second click of a double-click would press whatever a page put under the pointer in the meantime: it presses nothing. */
function dropSecondClick({ clientX, clientY }: MouseEvent) {
  const drop = (event: Event) => {
    const at = event as globalThis.MouseEvent
    if (Math.hypot(at.clientX - clientX, at.clientY - clientY) > NEAR_PX) return
    event.preventDefault()
    event.stopImmediatePropagation()
  }
  const kinds = ['pointerdown', 'mousedown', 'click', 'dblclick']
  for (const kind of kinds) window.addEventListener(kind, drop, true)
  window.setTimeout(() => { for (const kind of kinds) window.removeEventListener(kind, drop, true) }, DOUBLE_MS)
}

/** A click on a cell that opens its row: once, however often it is clicked, and not for a press on something in the cell. */
export function pressTableRowBlock(event: MouseEvent, onOpen: () => void) {
  const { target, currentTarget: cell } = event
  // A menu or a sheet that something in the cell opened tells its clicks here too.
  if (!(target instanceof Element) || !cell.contains(target) || ownPressInCellBlock(target, cell) || event.detail > 1) return
  if (event.detail === 1) dropSecondClick(event)
  onOpen()
}
