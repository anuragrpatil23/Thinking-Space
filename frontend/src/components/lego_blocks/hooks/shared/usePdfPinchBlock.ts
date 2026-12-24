import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react'
import { springAfterLayoutBlock } from '@/components/lego_blocks/units/pdfPageSpringBlock'
import { createPdfSidewaysPullBlock } from '@/components/lego_blocks/units/pdfSidewaysPullBlock'
import { listenForPdfZoomBlock } from '@/components/lego_blocks/units/pdfZoomGesturesBlock'
import {
  clearPdfZoomPreviewBlock,
  drawPdfZoomPreviewBlock,
  measurePdfZoomStartBlock,
  type PdfZoomStartBlock,
} from '@/components/lego_blocks/units/pdfZoomPreviewBlock'
import type { usePdfHeldPlaceBlock } from '@/components/lego_blocks/hooks/shared/usePdfHeldPlaceBlock'

/* Changes smaller than this are not a zoom. */
const SCALE_STEP_BLOCK = 0.01

/* A pinch, from the first touch to the new layout: the preview on the column,
   the wait until it has ended, and the spring home. The rest of the zoom is
   `usePdfZoomBlock`. */
export function usePdfPinchBlock({ viewportRef, columnRef, displayedScaleRef, scaleRef, holdPlace, holdScroll, holdScale, layOutAt }: {
  viewportRef: MutableRefObject<HTMLDivElement | null>
  columnRef: MutableRefObject<HTMLDivElement | null>
  /** The scale the pages are laid out at. */
  displayedScaleRef: MutableRefObject<number>
  /** The scale the reader set last. */
  scaleRef: MutableRefObject<number>
  /** From here on the reader's own scale counts, no longer a fit mode's. */
  holdScale: (scale: number) => void
  /** Lays the pages out before it returns. */
  layOutAt: (scale: number) => void
} & Pick<ReturnType<typeof usePdfHeldPlaceBlock>, 'holdPlace' | 'holdScroll'>): {
  gestureActive: boolean
  gestureActiveRef: MutableRefObject<boolean>
  /** Forgets the scale a gesture has reached. */
  dropPreview: () => void
} {
  const [gestureActive, setGestureActive] = useState(false)
  const gestureActiveRef = useRef(false)
  /* Where it began, the scale it has reached, and what waits. */
  const startRef = useRef<PdfZoomStartBlock | null>(null)
  const pendingScaleRef = useRef<number | null>(null)
  const previewFrameRef = useRef<number | null>(null)
  const commitTimerRef = useRef<number | null>(null)

  const clearPreview = useCallback(() => clearPdfZoomPreviewBlock(viewportRef.current, columnRef.current), [columnRef, viewportRef])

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

    const column = columnRef.current
    /* Displacement is measured on the page under the fingers, not on the
       column. The preview scales the gaps between pages while the layout keeps
       them fixed, so the column's top lands a few px off even when the focal
       page is exactly placed — and springing that phantom offset made a
       zoomed-in page bob up and back down. */
    let measured: HTMLElement | null = column
    if (start) {
      holdScroll(start, nextScale)
      measured = holdPlace(start.focalX, start.focalY) ?? column
    }
    /* The handoff from preview to real layout has to happen in one task.
       Dropping the transform here and letting React relayout on its own
       schedule left a frame in between — the pages snapped back to the old
       size for one paint, then jumped to the new one. The transform comes off
       first, because a transformed column changes the extents the scroll is
       clamped against. */
    springAfterLayoutBlock(column, measured, () => {
      clearPreview()
      layOutAt(nextScale)
    })
    setGestureActive(false)
  }, [cancelCommit, cancelPreviewFrame, clearPreview, columnRef, holdPlace, holdScroll, layOutAt, scaleRef])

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
        startRef.current = measurePdfZoomStartBlock(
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
            if (pendingScaleRef.current === null) return
            const laidOut = displayedScaleRef.current
            if (laidOut > 0) drawPdfZoomPreviewBlock(viewport, columnRef.current, startRef.current, pendingScaleRef.current / laidOut)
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
  }, [cancelCommit, cancelPreviewFrame, clearPreview, columnRef, commit, displayedScaleRef, holdScale, scaleRef, viewportRef])

  const dropPreview = useCallback(() => {
    pendingScaleRef.current = null
    cancelPreviewFrame()
    clearPreview()
  }, [cancelPreviewFrame, clearPreview])

  return { gestureActive, gestureActiveRef, dropPreview }
}
