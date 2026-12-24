/* The point of a page that a zoom holds still, as a fraction of that page's box.

   Restoring this is exact. Predicting the new scroll offset from the scale ratio
   is not: the pinch preview scales the gaps between pages and the padding, while
   the real layout keeps them fixed, and the difference showed up as a small jump
   at the end of every pinch, larger the further down the document. */
export interface PdfPageAnchorBlock {
  page: number
  fx: number
  fy: number
  /** Where the point is on screen, in viewport-local pixels. */
  focalX: number
  focalY: number
}

/** The page under a viewport-local point, read from what is on screen right now,
 *  a preview transform included: that is what the reader is looking at. */
export function pdfPageAnchorAtBlock(
  viewport: HTMLElement,
  pages: ReadonlyMap<number, HTMLElement>,
  focalX: number,
  focalY: number,
): PdfPageAnchorBlock | null {
  const viewportRect = viewport.getBoundingClientRect()
  const x = viewportRect.left + focalX
  const y = viewportRect.top + focalY
  let best: { page: number; rect: DOMRect; distance: number } | null = null
  for (const [page, element] of pages) {
    const rect = element.getBoundingClientRect()
    const distance = y < rect.top ? rect.top - y : y > rect.bottom ? y - rect.bottom : 0
    if (!best || distance < best.distance) best = { page, rect, distance }
    if (distance === 0) break
  }
  if (!best || best.rect.width <= 0 || best.rect.height <= 0) return null
  return {
    page: best.page,
    fx: (x - best.rect.left) / best.rect.width,
    fy: (y - best.rect.top) / best.rect.height,
    focalX,
    focalY,
  }
}

/** Scrolls so that the anchored point of the page is back where it was on screen. */
export function scrollToPdfPageAnchorBlock(viewport: HTMLElement, page: HTMLElement, anchor: PdfPageAnchorBlock): void {
  const pageRect = page.getBoundingClientRect()
  const viewportRect = viewport.getBoundingClientRect()
  viewport.scrollLeft += pageRect.left + anchor.fx * pageRect.width - (viewportRect.left + anchor.focalX)
  viewport.scrollTop += pageRect.top + anchor.fy * pageRect.height - (viewportRect.top + anchor.focalY)
}
