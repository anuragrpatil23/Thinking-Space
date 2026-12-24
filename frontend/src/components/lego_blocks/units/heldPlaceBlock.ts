/**
 * The line being read, for when the page breaks its lines anew: a window made narrow, a phone turned, larger text.
 * WebKit keeps how far down a page is scrolled and not what stands there, so a long note came back pages away.
 */
export interface HeldPlaceBlock {
  scroller: HTMLElement
  element: Element
  /** How far down the element, and down the scroller's own box, that line is: from 0 to 1. */
  inElement: number
  inScroller: number
}

/** Where in the box a person reads, near enough. The shortest thing met there says it best: not the page around it. */
const READ_AT = [0.3, 0.34, 0.38]

export function readPlaceBlock(scroller: HTMLElement): HeldPlaceBlock | null {
  const box = scroller.getBoundingClientRect()
  if (scroller.scrollTop <= 0 || box.height < 200 || box.width === 0) return null
  let best: { element: Element; y: number; rect: DOMRect } | null = null
  for (const part of READ_AT) {
    const y = box.top + box.height * part
    const element = document.elementsFromPoint(box.left + box.width / 2, y).find(one => one !== scroller && scroller.contains(one))
    const rect = element?.getBoundingClientRect()
    if (element && rect && rect.height > 0 && (!best || rect.height < best.rect.height)) best = { element, y, rect }
  }
  // An editor keeps its own place, and draws only the lines in sight: moved from outside it lands elsewhere
  if (!best || best.element.closest('.cm-editor')) return null
  return { scroller, element: best.element, inElement: (best.y - best.rect.top) / best.rect.height, inScroller: (best.y - box.top) / box.height }
}

/** Scrolls so that the line stands where it stood. Nothing where it is not there any more. */
export function returnToPlaceBlock({ scroller, element, inElement, inScroller }: HeldPlaceBlock): void {
  if (!scroller.isConnected || !scroller.contains(element)) return
  const box = scroller.getBoundingClientRect()
  const rect = element.getBoundingClientRect()
  if (box.height === 0 || rect.height === 0) return
  const off = rect.top + rect.height * inElement - (box.top + box.height * inScroller)
  if (Math.abs(off) > 1) scroller.scrollTop += off
}
