import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type MutableRefObject } from 'react'
import { flushSync } from 'react-dom'
import { springBackBlock } from '@/components/lego_blocks/units/pdfPageSpringBlock'
import { createPdfSidewaysPullBlock } from '@/components/lego_blocks/units/pdfSidewaysPullBlock'
import {
  pdfPageAnchorAtBlock,
  scrollToPdfPageAnchorBlock,
  type PdfPageAnchorBlock,
} from '@/components/lego_blocks/units/pdfZoomAnchorBlock'
import { listenForPdfZoomBlock, normalizePdfScaleBlock } from '@/components/lego_blocks/units/pdfZoomGesturesBlock'
import {
  computeDisplayedPdfScaleBlock,
  computeZoomScrollAnchorBlock,
  stepPdfZoomScaleBlock,
  type PdfNaturalPageMetricsBlock,
  type PdfZoomModeBlock,
} from '@/services/lego_blocks/units/pdfViewportBlock'

/* Changes smaller than this are not a zoom. */
const SCALE_STEP_BLOCK = 0.01

/* The layout as it was when a gesture began, and the point it is about, in
   viewport-local pixels. Read before the preview's transform goes on: a
   transformed column changes the scroll extents. */
interface ZoomStartBlock {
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

function measureZoomStartBlock(viewport: HTMLElement, column: HTMLElement | null, focalX: number, focalY: number, prevScale: number): ZoomStartBlock {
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
  const [gestureActive, setGestureActive] = useState(false)
  const gestureActiveRef = useRef(false)
  const ownScrollUntilRef = useRef(0)

  /* The state as the listeners need it: now, not at the last render. */
  const scaleRef = useRef(1)
  const zoomModeRef = useRef<PdfZoomModeBlock>('fit-width')
  /* The gesture: where it began, the scale it has reached, and what waits. */
  const startRef = useRef<ZoomStartBlock | null>(null)
  const pendingScaleRef = useRef<number | null>(null)
  const previewFrameRef = useRef<number | null>(null)
  const commitTimerRef = useRef<number | null>(null)
  /* What the next layout holds still: a point of a page, or, where no page
     could be found, a scroll offset worked out from the scales. */
  const pageAnchorRef = useRef<PdfPageAnchorBlock | null>(null)
  const scrollAnchorRef = useRef<{ scrollTop: number; scrollLeft: number } | null>(null)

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

  const clearPreview = useCallback(() => {
    const column = columnRef.current
    if (!column) return
    column.style.transform = ''
    column.style.transformOrigin = ''
    column.style.willChange = ''
    if (viewportRef.current) viewportRef.current.style.touchAction = ''
  }, [columnRef, viewportRef])

  /* Pure scale about the fingers, with nothing clamped: the reader sees the
     page exactly where the gesture puts it. Where the layout cannot hold that
     position, the commit springs it home instead of the preview fighting the
     fingers. */
  const drawPreview = useCallback((nextScale: number) => {
    const column = columnRef.current
    const baseScale = displayedScaleRef.current
    if (!column || !Number.isFinite(baseScale) || baseScale <= 0) return
    const ratio = nextScale / baseScale
    if (!Number.isFinite(ratio)) return
    if (Math.abs(ratio - 1) < 0.001) {
      clearPreview()
      return
    }
    const start = startRef.current
    column.style.transform = `scale(${ratio})`
    column.style.transformOrigin = start
      ? `${start.focalX - (start.columnLeft - start.scrollLeft)}px ${start.focalY - (start.columnTop - start.scrollTop)}px`
      : 'top center'
    column.style.willChange = 'transform, translate'
    /* Stop the scroller competing with the pinch for the same touches. */
    if (viewportRef.current) viewportRef.current.style.touchAction = 'none'
  }, [clearPreview, columnRef, viewportRef])

  const cancelCommit = useCallback(() => {
    if (commitTimerRef.current !== null) window.clearTimeout(commitTimerRef.current)
    commitTimerRef.current = null
  }, [])

  const cancelPreviewFrame = useCallback(() => {
    if (previewFrameRef.current !== null) window.cancelAnimationFrame(previewFrameRef.current)
    previewFrameRef.current = null
  }, [])

  /** Lays the pages out at the scale the gesture reached. */
  const commit = useCallback(() => {
    const nextScale = pendingScaleRef.current
    const start = startRef.current
    cancelPreviewFrame()
    cancelCommit()
    pendingScaleRef.current = null
    startRef.current = null
    gestureActiveRef.current = false
    if (nextScale === null || Math.abs(scaleRef.current - nextScale) < SCALE_STEP_BLOCK) {
      clearPreview()
      setGestureActive(false)
      return
    }

    const viewport = viewportRef.current
    const column = columnRef.current
    if (start) {
      scrollAnchorRef.current = computeZoomScrollAnchorBlock({ ...start, nextScale })
      pageAnchorRef.current = viewport && pdfPageAnchorAtBlock(viewport, pageRefs.current, start.focalX, start.focalY)
    }
    scaleRef.current = nextScale
    /* Displacement is measured on the page under the fingers, not on the
       column. The preview scales the gaps between pages while the layout keeps
       them fixed, so the column's top lands a few px off even when the focal
       page is exactly placed — and springing that phantom offset made a
       zoomed-in page bob up and back down. */
    const focalPage = pageAnchorRef.current?.page
    const measured = (focalPage !== undefined ? pageRefs.current.get(focalPage) : undefined) ?? column
    const before = measured?.getBoundingClientRect()
    /* The handoff from preview to real layout has to happen in one task.
       Dropping the transform here and letting React relayout on its own
       schedule left a frame in between — the pages snapped back to the old
       size for one paint, then jumped to the new one. flushSync runs the
       render and the anchor's layout effect synchronously, so the browser
       never paints the gap. The transform comes off first, because a
       transformed column changes the extents the scroll is clamped against. */
    clearPreview()
    flushSync(() => setScale(nextScale))
    /* Whatever the layout could not honour — centring, the ends of the scroll
       — is the gap between where the fingers left the page and where it now
       sits. Same task as the layout, so it is never painted as a jump. */
    if (column && measured && before) {
      /* `before` includes any spring still settling from the last gesture;
         stop it before measuring `after`, so the new spring starts from
         everything the eye can see. */
      for (const animation of column.getAnimations()) animation.cancel()
      column.style.translate = ''
      const after = measured.getBoundingClientRect()
      springBackBlock(column, before.left - after.left, before.top - after.top)
    }
    setGestureActive(false)
  }, [cancelCommit, cancelPreviewFrame, clearPreview, columnRef, pageRefs, viewportRef])

  const holdScale = useCallback((nextScale: number) => {
    if (zoomModeRef.current === 'manual') return
    zoomModeRef.current = 'manual'
    setMode('manual')
    scaleRef.current = nextScale
    setScale(nextScale)
  }, [])

  /* Attached once for the life of the viewport, not on every zoom: everything
     here reads live state through refs. */
  useEffect(() => {
    const viewport = viewportRef.current
    if (!viewport) return
    const pull = createPdfSidewaysPullBlock(viewport, () => columnRef.current)
    const shownScale = () => pendingScaleRef.current ?? displayedScaleRef.current
    const stopListening = listenForPdfZoomBlock(viewport, {
      laidOutScale: () => displayedScaleRef.current,
      shownScale,
      isZooming: () => startRef.current !== null,
      begin: (clientX, clientY) => {
        const rect = viewport.getBoundingClientRect()
        startRef.current = measureZoomStartBlock(
          viewport,
          columnRef.current,
          clientX - rect.left - viewport.clientLeft,
          clientY - rect.top - viewport.clientTop,
          displayedScaleRef.current,
        )
        gestureActiveRef.current = true
        setGestureActive(true)
      },
      holdScale,
      preview: (nextScale) => {
        if (Math.abs((pendingScaleRef.current ?? scaleRef.current) - nextScale) < SCALE_STEP_BLOCK) return false
        pendingScaleRef.current = nextScale
        if (previewFrameRef.current === null) {
          previewFrameRef.current = window.requestAnimationFrame(() => {
            previewFrameRef.current = null
            if (pendingScaleRef.current !== null) drawPreview(pendingScaleRef.current)
          })
        }
        return true
      },
      commitAfter: (ms) => {
        cancelCommit()
        commitTimerRef.current = window.setTimeout(() => {
          commitTimerRef.current = null
          commit()
        }, ms)
      },
      cancelCommit,
      commitWaiting: () => { if (commitTimerRef.current !== null) commit() },
    }, (event) => { if (!gestureActiveRef.current) pull.wheel(event) })
    return () => {
      cancelPreviewFrame()
      cancelCommit()
      clearPreview()
      stopListening()
      pull.dispose()
    }
  }, [cancelCommit, cancelPreviewFrame, clearPreview, columnRef, commit, drawPreview, holdScale, viewportRef])

  /* The buttons and keys have no cursor or fingers to zoom about, so they hold
     the middle of the window: the closest thing to what is being looked at. */
  const holdMiddle = useCallback((nextScale?: number) => {
    const viewport = viewportRef.current
    if (!viewport) return
    const focalX = viewport.clientWidth / 2
    const focalY = viewport.clientHeight / 2
    pageAnchorRef.current = pdfPageAnchorAtBlock(viewport, pageRefs.current, focalX, focalY)
    if (nextScale === undefined) return
    const start = measureZoomStartBlock(viewport, columnRef.current, focalX, focalY, displayedScaleRef.current)
    scrollAnchorRef.current = computeZoomScrollAnchorBlock({ ...start, nextScale })
  }, [columnRef, pageRefs, viewportRef])

  const dropPreview = useCallback(() => {
    pendingScaleRef.current = null
    cancelPreviewFrame()
    clearPreview()
  }, [cancelPreviewFrame, clearPreview])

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
