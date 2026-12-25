import { tableCellAtBlock, type TableCellsPartsBlock } from '@/components/lego_blocks/units/tableCellsPartsBlock'

/** A press that moved this far is a drag, also within its own cell. */
const DRAGS_FROM_PX = 4

/**
 * Selects from a pressed cell to where the pointer goes. While it is down and beyond the box's edge,
 * the table goes on scrolling and the block with it. Runs only then (docs/contracts/ENERGY.md).
 */
export function dragTableCellsBlock({ box, store }: TableCellsPartsBlock, start: { line: number; column: number; x: number; y: number }, press: { dragged: boolean }, inText: boolean) {
  const pointer = { x: 0, y: 0 }
  let frame = 0
  const to = (target: Element | null) => {
    const at = tableCellAtBlock(box, target)
    if (!at) return
    const isHere = at.line === start.line && at.column === start.column
    if (!press.dragged && isHere && (inText || !(Math.hypot(pointer.x - start.x, pointer.y - start.y) >= DRAGS_FROM_PX))) return
    if (inText) {
      if (!press.dragged) box.current?.focus({ preventScroll: true })
      window.getSelection()?.removeAllRanges()
    }
    press.dragged = true
    store.set({ line: start.line, column: start.column, toLine: at.line, toColumn: at.column })
  }
  const pull = () => {
    frame = 0
    const edge = box.current
    if (!edge || !press.dragged) return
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
