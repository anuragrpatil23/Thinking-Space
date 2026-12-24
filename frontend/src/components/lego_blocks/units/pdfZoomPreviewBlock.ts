/* A pinch before the pages are laid out again: the page column is only scaled,
   by a transform, about the point under the fingers. */

/* The layout as it was when a gesture began, and the point it is about, in
   viewport-local pixels. Read before the preview's transform goes on: a
   transformed column changes the scroll extents. */
export interface PdfZoomStartBlock {
  focalX: number
  focalY: number
  scrollTop: number
  scrollLeft: number
  prevScale: number
  viewportWidth: number
  viewportHeight: number
  contentWidth: number
  contentHeight: number
  /** The page column's corner, in scroll-content coordinates. */
  columnLeft: number
  columnTop: number
}

export function measurePdfZoomStartBlock(viewport: HTMLElement, column: HTMLElement | null, focalX: number, focalY: number, prevScale: number): PdfZoomStartBlock {
  const rect = viewport.getBoundingClientRect()
  const columnRect = column?.getBoundingClientRect()
  return {
    focalX,
    focalY,
    scrollTop: viewport.scrollTop,
    scrollLeft: viewport.scrollLeft,
    prevScale,
    viewportWidth: viewport.clientWidth,
    viewportHeight: viewport.clientHeight,
    contentWidth: viewport.scrollWidth,
    contentHeight: viewport.scrollHeight,
    columnLeft: columnRect ? columnRect.left - rect.left - viewport.clientLeft + viewport.scrollLeft : 0,
    columnTop: columnRect ? columnRect.top - rect.top - viewport.clientTop + viewport.scrollTop : 0,
  }
}

export function clearPdfZoomPreviewBlock(viewport: HTMLElement | null, column: HTMLElement | null): void {
  if (!column) return
  column.style.transform = ''
  column.style.transformOrigin = ''
  column.style.willChange = ''
  if (viewport) viewport.style.touchAction = ''
}

/* Pure scale about the fingers, with nothing clamped: the reader sees the page
   exactly where the gesture puts it. Where the layout cannot hold that
   position, the commit springs it home instead of the preview fighting the
   fingers. */
export function drawPdfZoomPreviewBlock(viewport: HTMLElement | null, column: HTMLElement | null, start: PdfZoomStartBlock | null, ratio: number): void {
  if (!column || !Number.isFinite(ratio)) return
  if (Math.abs(ratio - 1) < 0.001) {
    clearPdfZoomPreviewBlock(viewport, column)
    return
  }
  column.style.transform = `scale(${ratio})`
  column.style.transformOrigin = start
    ? `${start.focalX - (start.columnLeft - start.scrollLeft)}px ${start.focalY - (start.columnTop - start.scrollTop)}px`
    : 'top center'
  column.style.willChange = 'transform, translate'
  /* Stop the scroller competing with the pinch for the same touches. */
  if (viewport) viewport.style.touchAction = 'none'
}
