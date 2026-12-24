import { useCallback, useLayoutEffect, useMemo, useRef, useState, type MutableRefObject } from 'react'
import { flushSync } from 'react-dom'
import { usePdfHeldPlaceBlock } from '@/components/lego_blocks/hooks/shared/usePdfHeldPlaceBlock'
import { usePdfPinchBlock } from '@/components/lego_blocks/hooks/shared/usePdfPinchBlock'
import { normalizePdfScaleBlock } from '@/components/lego_blocks/units/pdfZoomGesturesBlock'
import { measurePdfZoomStartBlock } from '@/components/lego_blocks/units/pdfZoomPreviewBlock'
import {
  computeDisplayedPdfScaleBlock,
  stepPdfZoomScaleBlock,
  type PdfNaturalPageMetricsBlock,
  type PdfZoomModeBlock,
} from '@/services/lego_blocks/units/pdfViewportBlock'

export interface PdfZoomBlock {
  zoomMode: PdfZoomModeBlock
  /** The scale the reader set; counts only in the 'manual' mode. */
  scale: number
  /** The one scale the whole document is laid out at. */
  displayedScale: number
  /** A pinch is under way: pages keep their bitmaps, so it never competes with pdf.js for the main thread. */
  gestureActive: boolean
  gestureActiveRef: MutableRefObject<boolean>
  /** Until this time (performance.now) the viewer moves the page itself, which is not the reader scrolling. */
  ownScrollUntilRef: MutableRefObject<number>
  /** To the next round number, about the middle of the window. */
  stepZoom: (direction: 1 | -1) => void
  /** Changes mode and holds the place being read. */
  setZoomMode: (mode: Exclude<PdfZoomModeBlock, 'manual'>) => void
}

/* The reader's zoom: a magnifying glass on a spring, as in Preview. During a
   pinch the page column is only scaled, exactly where the fingers take it; at
   the end the pages are laid out at the new scale with the point under the
   fingers held still, and what the layout cannot honour springs home.
   See docs/reference/blocks/pdf-reader.md, "Zoom feel". */
export function usePdfZoomBlock({ viewportRef, columnRef, pageRefs, viewportWidth, viewportHeight, pageMetrics }: {
  viewportRef: MutableRefObject<HTMLDivElement | null>
  /** The page column. This, not the scroll container, is what a pinch scales: scaling the
   *  container shrinks the window itself, and shows the surround instead of more pages. */
  columnRef: MutableRefObject<HTMLDivElement | null>
  pageRefs: MutableRefObject<Map<number, HTMLDivElement>>
  viewportWidth: number
  viewportHeight: number
  /** Page 1's own size, from which the fit modes take the scale. */
  pageMetrics: PdfNaturalPageMetricsBlock
}): PdfZoomBlock {
  const [scale, setScale] = useState(1)
  const [zoomMode, setMode] = useState<PdfZoomModeBlock>('fit-width')
  /* The state as the listeners need it: now, not at the last render. */
  const scaleRef = useRef(1)
  const zoomModeRef = useRef<PdfZoomModeBlock>('fit-width')

  /* One scale for the whole document, derived from page 1. Each page then
     renders at its own natural size times that scale, which is what makes a
     mixed-size document lay out correctly. */
  const displayedScale = useMemo(() => computeDisplayedPdfScaleBlock({
    zoomMode, scale, viewportWidth, viewportHeight, pageMetrics,
  }), [pageMetrics, scale, viewportHeight, viewportWidth, zoomMode])

  /* Synced before paint, not after: the next gesture measures its preview
     against this, and a pinch begun in the gap between a commit's render and a
     passive effect read the old scale and jumped. */
  const displayedScaleRef = useRef(displayedScale)
  useLayoutEffect(() => {
    displayedScaleRef.current = displayedScale
  }, [displayedScale])

  const { ownScrollUntilRef, holdPlace, holdScroll } = usePdfHeldPlaceBlock({ viewportRef, pageRefs, displayedScale, zoomMode })

  const holdScale = useCallback((nextScale: number) => {
    if (zoomModeRef.current === 'manual') return
    zoomModeRef.current = 'manual'
    setMode('manual')
    scaleRef.current = nextScale
    setScale(nextScale)
  }, [])

  const layOutAt = useCallback((nextScale: number) => {
    scaleRef.current = nextScale
    flushSync(() => setScale(nextScale))
  }, [])

  const { gestureActive, gestureActiveRef, dropPreview } = usePdfPinchBlock({
    viewportRef, columnRef, displayedScaleRef, scaleRef, holdPlace, holdScroll, holdScale, layOutAt,
  })

  /* The buttons and keys have no cursor or fingers to zoom about, so they hold
     the middle of the window: the closest thing to what is being looked at. */
  const holdMiddle = useCallback((nextScale?: number) => {
    const viewport = viewportRef.current
    if (!viewport) return
    const focalX = viewport.clientWidth / 2
    const focalY = viewport.clientHeight / 2
    holdPlace(focalX, focalY)
    if (nextScale !== undefined) holdScroll(measurePdfZoomStartBlock(viewport, columnRef.current, focalX, focalY, displayedScaleRef.current), nextScale)
  }, [columnRef, holdPlace, holdScroll, viewportRef])

  const stepZoom = useCallback((direction: 1 | -1) => {
    const nextScale = normalizePdfScaleBlock(stepPdfZoomScaleBlock(displayedScaleRef.current, direction))
    /* Already at the last stop: no layout follows, and the anchor would wait
       for a later, unrelated one and scroll that to this place. */
    if (zoomModeRef.current === 'manual' && nextScale === displayedScaleRef.current) return
    holdMiddle(nextScale)
    dropPreview()
    zoomModeRef.current = 'manual'
    setMode('manual')
    scaleRef.current = nextScale
    setScale(nextScale)
  }, [dropPreview, holdMiddle])

  /* Holds the place being read too: the raw scroll offset is another page at
     another zoom. */
  const setZoomMode = useCallback((mode: Exclude<PdfZoomModeBlock, 'manual'>) => {
    if (mode !== zoomModeRef.current) holdMiddle()
    dropPreview()
    zoomModeRef.current = mode
    setMode(mode)
  }, [dropPreview, holdMiddle])

  return { zoomMode, scale, displayedScale, gestureActive, gestureActiveRef, ownScrollUntilRef, stepZoom, setZoomMode }
}
