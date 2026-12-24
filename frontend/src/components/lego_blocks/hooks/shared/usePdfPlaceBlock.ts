import { useCallback, useEffect, useLayoutEffect, useRef, useState, type MutableRefObject } from 'react'
import { currentPdfPageBlock } from '@/services/lego_blocks/units/pdfCurrentPageBlock'
import {
  computePdfReadingRestoreDeltaBlock,
  locatePdfReadingPositionBlock,
  type PdfReadingPositionBlock,
} from '@/services/lego_blocks/units/pdfReadingPositionBlock'

/* Scrolling that has been still this long has arrived. */
const ARRIVED_MS_BLOCK = 160
/* Further than this many screens is a jump, not a glide: smooth scrolling
   there only shows blank paper rushing by. */
const GLIDE_SCREENS_BLOCK = 3

/** Where reading starts in the pane: under the header and controls laid over it. */
export const viewTopOf = (pane: HTMLElement) =>
  pane.getBoundingClientRect().top + (parseFloat(getComputedStyle(pane).scrollPaddingTop) || 0)

/* Where the reader is in an open PDF: which page, the same words when the
   window changes size, and the way back from a jump. Always a page and a
   fraction of it, never a scroll offset, which is another page at another
   width (docs/reference/blocks/pdf-reader.md). */
export function usePdfPlaceBlock({ path, numPages, viewportRef, pageRefs, setPageNumber, viewportWidth, viewportHeight, displayedScale }: {
  path: string
  numPages: number
  viewportRef: MutableRefObject<HTMLElement | null>
  pageRefs: MutableRefObject<Map<number, HTMLDivElement>>
  setPageNumber: (page: number) => void
  viewportWidth: number
  viewportHeight: number
  displayedScale: number
}): {
  /** Scrolls the pane, gliding when it is near, and holds the page number at `page` until it arrives. */
  travelTo: (top: number, page?: number, immediate?: boolean) => void
  /** Keeps the place being read, for the way back. Call before a jump. */
  rememberPlace: () => void
  /** The page the way back leads to; null when there is none. */
  backPage: number | null
  goBack: () => void
  forgetBack: () => void
} {
  const heldRef = useRef<PdfReadingPositionBlock | null>(null)
  /* A jump under way: the page asked for is the page, not the ones passed. */
  const travellingRef = useRef(false)
  const arriveTimerRef = useRef<number | null>(null)
  const [back, setBack] = useState<readonly PdfReadingPositionBlock[]>([])

  const placeNow = useCallback(() => {
    const pane = viewportRef.current
    if (!pane) return null
    return locatePdfReadingPositionBlock({
      numPages,
      viewportTop: viewTopOf(pane),
      pageRectFor: (page) => pageRefs.current.get(page)?.getBoundingClientRect() ?? null,
    })
  }, [numPages, pageRefs, viewportRef])

  const topOf = useCallback((place: PdfReadingPositionBlock): number | null => {
    const pane = viewportRef.current
    const rect = pageRefs.current.get(place.page)?.getBoundingClientRect()
    if (!pane || !rect || !(rect.height > 0)) return null
    return pane.scrollTop + computePdfReadingRestoreDeltaBlock({ position: place, viewportTop: viewTopOf(pane), pageRect: rect })
  }, [pageRefs, viewportRef])

  const look = useCallback(() => {
    const pane = viewportRef.current
    if (!pane) return
    const place = placeNow()
    if (!place) return
    heldRef.current = place
    if (travellingRef.current) return
    const page = currentPdfPageBlock({
      numPages,
      viewTop: viewTopOf(pane),
      viewBottom: pane.getBoundingClientRect().bottom,
      atEnd: pane.scrollTop > 0 && pane.scrollTop + pane.clientHeight >= pane.scrollHeight - 2,
      pageRectFor: (n) => pageRefs.current.get(n)?.getBoundingClientRect() ?? null,
    })
    if (page !== null) setPageNumber(page)
  }, [numPages, pageRefs, placeNow, setPageNumber, viewportRef])

  const arriveSoon = useCallback((then: () => void) => {
    if (arriveTimerRef.current !== null) window.clearTimeout(arriveTimerRef.current)
    arriveTimerRef.current = window.setTimeout(() => {
      arriveTimerRef.current = null
      travellingRef.current = false
      then()
    }, ARRIVED_MS_BLOCK)
  }, [])

  useEffect(() => {
    const pane = viewportRef.current
    if (!pane || numPages <= 0) return
    let frame: number | null = null
    const onScroll = () => {
      if (travellingRef.current) arriveSoon(look)
      if (frame === null) frame = window.requestAnimationFrame(() => { frame = null; look() })
    }
    /* A hand on the page ends the jump: from here it is the reader moving. */
    const onHand = () => { travellingRef.current = false }
    pane.addEventListener('scroll', onScroll, { passive: true })
    pane.addEventListener('wheel', onHand, { passive: true })
    pane.addEventListener('touchstart', onHand, { passive: true })
    /* The remembered place is put back before paint, and its scroll event can pass
       before this listens: a book read last on another device stayed blank at page 1. */
    if (pane.scrollTop > 0) look()
    return () => {
      pane.removeEventListener('scroll', onScroll)
      pane.removeEventListener('wheel', onHand)
      pane.removeEventListener('touchstart', onHand)
      if (frame !== null) window.cancelAnimationFrame(frame)
      if (arriveTimerRef.current !== null) window.clearTimeout(arriveTimerRef.current)
      arriveTimerRef.current = null
      travellingRef.current = false
    }
  }, [arriveSoon, look, numPages, viewportRef])

  useEffect(() => {
    heldRef.current = null
    setBack([])
  }, [path])

  /* A turned iPad, a dragged window edge, a sidebar opened, full screen: the
     pages change size and the same words stay at the top. Before paint. A zoom
     keeps its own point (the one under the fingers) and never changes the
     window, so it is not this effect's. */
  const sizeRef = useRef({ width: viewportWidth, height: viewportHeight })
  useLayoutEffect(() => {
    const before = sizeRef.current
    if (viewportWidth <= 0 || viewportHeight <= 0) return // hidden: come back to the size it had
    sizeRef.current = { width: viewportWidth, height: viewportHeight }
    if (before.width === viewportWidth && before.height === viewportHeight) return
    const pane = viewportRef.current
    const top = heldRef.current && topOf(heldRef.current)
    if (pane && typeof top === 'number' && Math.abs(top - pane.scrollTop) > 1) pane.scrollTop = top
  }, [displayedScale, topOf, viewportHeight, viewportRef, viewportWidth])

  const travelTo = useCallback((top: number, page?: number, immediate = false) => {
    const pane = viewportRef.current
    if (!pane) return
    const far = Math.abs(top - pane.scrollTop) > pane.clientHeight * GLIDE_SCREENS_BLOCK
    if (page !== undefined) {
      travellingRef.current = true
      setPageNumber(page)
      arriveSoon(look)
    }
    pane.scrollTo({ top: Math.max(0, top), behavior: immediate || far ? 'auto' : 'smooth' })
  }, [arriveSoon, look, setPageNumber, viewportRef])

  const rememberPlace = useCallback(() => {
    const place = placeNow()
    if (place) setBack((places) => [...places, place])
  }, [placeNow])

  const goBack = useCallback(() => {
    const place = back[back.length - 1]
    const top = place && topOf(place)
    setBack(back.slice(0, -1))
    if (place && typeof top === 'number') travelTo(top, place.page)
  }, [back, topOf, travelTo])

  const forgetBack = useCallback(() => setBack([]), [])

  return { travelTo, rememberPlace, backPage: back[back.length - 1]?.page ?? null, goBack, forgetBack }
}
