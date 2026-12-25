import type { TableSelectionBoxBlock } from '@/services/lego_blocks/units/tableSelectionBlock'

// Where a table's cells lie, drawn or not, read from the page. In the table's
// own pixels (offset sizes), so that a zoomed surface changes nothing.

const lineAt = (body: HTMLElement, line: number) => body.querySelector<HTMLElement>(`tr[data-line="${line}"]`)

/** The rectangle over a block of cells. Lines off screen are reckoned from the height of the others. */
export function tableBlockPlaceBlock({ body, cells, box, pins, start, end, lineHeight }: {
  body: HTMLTableSectionElement
  /** The heading cells, which have every column's place and width. */
  cells: ReadonlyArray<HTMLElement | null>
  box: TableSelectionBoxBlock
  pins: number
  /** The lines drawn now. */
  start: number
  end: number
  lineHeight: number
}): { top: number; height: number; left: number; width: number; behind: number | null; pinned: { left: number; width: number } | null } | null {
  const edgeOf = (line: number, isBottom: boolean) => {
    const row = lineAt(body, line)
    if (row) return row.offsetTop + (isBottom ? row.offsetHeight : 0)
    const last = lineAt(body, end - 1)
    if (line >= end && last) return last.offsetTop + last.offsetHeight + (line - end + (isBottom ? 1 : 0)) * lineHeight
    return body.offsetTop + (Math.min(line, start) + (isBottom ? 1 : 0)) * lineHeight
  }
  const from = cells[box.left]
  const to = cells[box.right]
  if (!from || !to) return null
  const top = edgeOf(box.top, false)
  const height = edgeOf(box.bottom, true) - top
  // A pinned heading's offset moves as the table slides; its column's place is the widths before it.
  const before = (index: number) => cells.slice(0, index).reduce((sum, cell) => sum + (cell?.offsetWidth ?? 0), 0)
  const free = Math.max(box.left, pins)
  const left = before(free)
  const isOnPins = box.left < pins
  const pinnedLeft = before(box.left)
  return {
    top,
    height,
    behind: pins > 0 ? left - before(pins) : null,
    left,
    width: free > box.right ? 0 : before(box.right + 1) - left,
    pinned: isOnPins ? { left: pinnedLeft, width: before(Math.min(box.right + 1, pins)) - pinnedLeft } : null,
  }
}

/** The nearest thing round an element that scrolls down; `null` for the window. */
export function scrollsDownBlock(from: HTMLElement): HTMLElement | null {
  for (let at = from.parentElement; at; at = at.parentElement) {
    if (/(auto|scroll)/.test(getComputedStyle(at).overflowY) && at.scrollHeight > at.clientHeight) return at
  }
  return null
}

/** Brings a cell into view: over to its column, down to its line, which may not be drawn yet. */
export function revealTableCellBlock(given: {
  box: HTMLElement | null
  body: HTMLTableSectionElement | null
  /** The column's heading. */
  head: HTMLElement | null
  /** Whether the box itself scrolls down, or the page does. */
  scrollsDown: boolean
  line: number
  column: number
  pins: number
  lineHeight: number
}, tries = 3): void {
  const { box, body, head, line, column, pins, lineHeight } = given
  if (!box || !body) return
  const seen = box.getBoundingClientRect()
  if (head && column >= pins) {
    const cell = head.getBoundingClientRect()
    const pinned = pins > 0 ? [...(head.parentElement?.children ?? [])].slice(0, pins).reduce((sum, one) => sum + (one as HTMLElement).offsetWidth, 0) : 0
    if (cell.left < seen.left + pinned) box.scrollLeft -= seen.left + pinned - cell.left
    else if (cell.right > seen.right) box.scrollLeft += Math.min(cell.right - seen.right, cell.left - seen.left - pinned)
  }
  const scroller = given.scrollsDown ? box : scrollsDownBlock(box)
  if (!scroller) return
  const room = scroller.getBoundingClientRect()
  // On a page that scrolls, its small title and the table's own bar cover the top too.
  const over = given.scrollsDown ? 0 : (parseFloat(getComputedStyle(scroller).scrollPaddingTop) || 0) + (parseFloat(getComputedStyle(box).getPropertyValue('--table-bar-over')) || 0)
  const covered = over + (head ? head.getBoundingClientRect().height : 0)
  const row = lineAt(body, line)
  if (row) {
    const at = row.getBoundingClientRect()
    if (at.top < room.top + covered) scroller.scrollTop -= room.top + covered - at.top
    else if (at.bottom > room.bottom) scroller.scrollTop += at.bottom - room.bottom
    return
  }
  scroller.scrollTop += body.getBoundingClientRect().top + line * lineHeight - room.top - room.height / 2
  // Drawn by the next frame; then it is brought in exactly.
  if (tries > 0) requestAnimationFrame(() => requestAnimationFrame(() => revealTableCellBlock(given, tries - 1)))
}
