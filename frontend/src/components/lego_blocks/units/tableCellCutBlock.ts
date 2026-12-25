import type { PointerEvent } from 'react'

/**
 * In a table that holds its widths, words that do not fit a cell end at its edge (`.ltm-table-held`, themes/table.css).
 * The pointer on such a cell reads all of them in its title, unless the page gave it one of its own.
 */
export function titleCutCellBlock({ target }: Pick<PointerEvent, 'target'>): void {
  const cell = target instanceof Element ? target.closest<HTMLElement>('td[data-col]') : null
  if (!cell || (cell.title && cell.dataset.cut === undefined)) return
  // Two px of rounding are no lost letter; a pinned cell also counts the shade past its edge.
  const isCut = cell.scrollWidth - cell.clientWidth > (cell.classList.contains('ltm-table-pin-edge') ? 11 : 2)
  if (isCut) { cell.dataset.cut = ''; cell.title = cell.innerText ?? cell.textContent ?? '' }
  else if (cell.dataset.cut !== undefined) { delete cell.dataset.cut; cell.removeAttribute('title') }
}
