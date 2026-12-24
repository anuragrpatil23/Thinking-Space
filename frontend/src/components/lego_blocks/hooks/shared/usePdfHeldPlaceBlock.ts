import { useCallback, useLayoutEffect, useRef, type MutableRefObject } from 'react'
import {
  pdfPageAnchorAtBlock,
  scrollToPdfPageAnchorBlock,
  type PdfPageAnchorBlock,
} from '@/components/lego_blocks/units/pdfZoomAnchorBlock'
import type { PdfZoomStartBlock } from '@/components/lego_blocks/units/pdfZoomPreviewBlock'
import { computeZoomScrollAnchorBlock, type PdfZoomModeBlock } from '@/services/lego_blocks/units/pdfViewportBlock'

/* The place the next layout of a PDF holds still: a point of a page, or, where
   no page could be found, a scroll offset worked out from the scales. */
export function usePdfHeldPlaceBlock({ viewportRef, pageRefs, displayedScale, zoomMode }: {
  viewportRef: MutableRefObject<HTMLDivElement | null>
  pageRefs: MutableRefObject<Map<number, HTMLDivElement>>
  displayedScale: number
  zoomMode: PdfZoomModeBlock
}): {
  /** Until this time (performance.now) the viewer moves the page itself, which is not the reader scrolling. */
  ownScrollUntilRef: MutableRefObject<number>
  /** The point is viewport-local. Gives the element of the page it is on. */
  holdPlace: (focalX: number, focalY: number) => HTMLDivElement | undefined
  /** For when that page is gone by then. */
  holdScroll: (start: PdfZoomStartBlock, nextScale: number) => void
} {
  const ownScrollUntilRef = useRef(0)
  const pageAnchorRef = useRef<PdfPageAnchorBlock | null>(null)
  const scrollAnchorRef = useRef<{ scrollTop: number; scrollLeft: number } | null>(null)

  /* Runs after the scale-driven relayout but before paint, so the focal point
     never visibly drifts. Page containers carry explicit per-page heights, so
     the geometry here is already final even though pdf.js re-rasters async.
     The mode is a dependency too: a change of mode whose scale happens to match
     must still spend its anchor, or it would fire at a later, unrelated zoom. */
  useLayoutEffect(() => {
    const pageAnchor = pageAnchorRef.current
    const scrollAnchor = scrollAnchorRef.current
    if (pageAnchor || scrollAnchor) ownScrollUntilRef.current = performance.now() + 250
    pageAnchorRef.current = null
    scrollAnchorRef.current = null
    const viewport = viewportRef.current
    if (!viewport) return
    const page = pageAnchor && pageRefs.current.get(pageAnchor.page)
    if (pageAnchor && page) {
      scrollToPdfPageAnchorBlock(viewport, page, pageAnchor)
    } else if (scrollAnchor) {
      viewport.scrollTop = scrollAnchor.scrollTop
      viewport.scrollLeft = scrollAnchor.scrollLeft
    }
  }, [displayedScale, pageRefs, viewportRef, zoomMode])

  const holdPlace = useCallback((focalX: number, focalY: number) => {
    const viewport = viewportRef.current
    const anchor = viewport && pdfPageAnchorAtBlock(viewport, pageRefs.current, focalX, focalY)
    pageAnchorRef.current = anchor
    return anchor ? pageRefs.current.get(anchor.page) : undefined
  }, [pageRefs, viewportRef])

  const holdScroll = useCallback((start: PdfZoomStartBlock, nextScale: number) => {
    scrollAnchorRef.current = computeZoomScrollAnchorBlock({ ...start, nextScale })
  }, [])

  return { ownScrollUntilRef, holdPlace, holdScroll }
}
