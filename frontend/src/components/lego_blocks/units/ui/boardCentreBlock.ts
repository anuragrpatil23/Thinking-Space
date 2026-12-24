// Bringing one box on a board to the middle of the view, as after a search picks it.
// The canvas (FreeformCanvasBlock) moves the board under it; a sheet that scrolls is scrolled.
// The box asks by an event that bubbles up to whatever holds it, so a board needs no handle on its canvas.

/** The event a box sends up to the canvas holding it; the canvas cancels it once it has moved. */
export const BOARD_CENTRE_EVENT_BLOCK = 'thinking-space:board-centre'

/** Brings `el` to the middle of the board's view: the canvas moves to it, else the page scrolls to it. */
export function centreOnBoardBlock(el: Element): void {
  const moved = !el.dispatchEvent(new Event(BOARD_CENTRE_EVENT_BLOCK, { bubbles: true, cancelable: true }))
  if (!moved) el.scrollIntoView?.({ block: 'center', inline: 'center', behavior: 'smooth' })
}
