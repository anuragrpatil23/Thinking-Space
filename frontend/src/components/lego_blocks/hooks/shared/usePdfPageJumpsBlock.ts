import { useCallback, useEffect, type MutableRefObject } from 'react'
import { READING_JUMP_EVENT_ORCH, takeReadingJumpOrch } from '@/services/orchestrators/readingLibraryOrch'

/* Scrolls the reader's own pane and nothing around it. `scrollIntoView` also moves every pane
   outside it: inside a tab's page, that took the page's title off the screen. */
function scrollReaderTo(el: HTMLElement, behavior: ScrollBehavior, travel?: (top: number) => void): void {
  let pane = el.parentElement
  while (pane && !/auto|scroll/.test(getComputedStyle(pane).overflowY)) pane = pane.parentElement
  if (!pane) { el.scrollIntoView({ behavior, block: 'start' }); return }
  const above = (parseFloat(getComputedStyle(el).scrollMarginTop) || 0) + (parseFloat(getComputedStyle(pane).scrollPaddingTop) || 0)
  const top = pane.scrollTop + el.getBoundingClientRect().top - pane.getBoundingClientRect().top - pane.clientTop - above
  if (travel) travel(top)
  else pane.scrollTo({ top, behavior })
}

/* Going to a page of the open PDF: by the reader's own controls (the returned
   function), because the owner asked for one (`askedPage`), or because the
   Reading tab was asked for a mark. */
export function usePdfPageJumpsBlock({ path, numPages, pageRefs, setPageNumber, askedPage, travelTo, pageNumberRef, previewVersion = 0 }: {
  path: string
  numPages: number
  pageRefs: MutableRefObject<Map<number, HTMLDivElement>>
  setPageNumber: (page: number) => void
  askedPage?: number
  /** How the reader moves (usePdfPlaceBlock), so the page number holds until it arrives. */
  travelTo?: (top: number, page?: number, immediate?: boolean) => void
  pageNumberRef?: MutableRefObject<number>
  /** For a preview, which keeps no place: how often its file was replaced while it was open. */
  previewVersion?: number
}): (page: number, immediate?: boolean) => void {
  const scrollToPage = useCallback((page: number, immediate = false) => {
    const el = pageRefs.current.get(page)
    if (el) scrollReaderTo(el, immediate ? 'auto' : 'smooth', travelTo && ((top) => travelTo(top, page, immediate)))
  }, [pageRefs, travelTo])

  const openAt = useCallback((page: number) => {
    setPageNumber(page)
    /* Two frames: the page element exists only once the render window has
       moved to include it. */
    requestAnimationFrame(() => requestAnimationFrame(() => scrollToPage(page, true)))
  }, [scrollToPage, setPageNumber])

  /* A preview goes back to the page it was on. */
  useEffect(() => {
    if (previewVersion > 0 && numPages > 0 && pageNumberRef) scrollToPage(Math.min(pageNumberRef.current, numPages), true)
  }, [numPages, pageNumberRef, previewVersion, scrollToPage])

  /* The page the owner asked for. Once per ask: the reader is then free to move. */
  useEffect(() => {
    if (numPages > 0 && askedPage) openAt(Math.max(1, Math.min(Math.round(askedPage), numPages)))
  }, [askedPage, numPages, openAt, path])

  /* "Open at this mark", from the Reading tab. Taken when the document has
     its pages, and heard directly when this reader is already open. */
  useEffect(() => {
    if (numPages <= 0) return
    const jumpBlock = () => {
      const page = takeReadingJumpOrch(path)?.page
      if (page && page >= 1 && page <= numPages) openAt(page)
    }
    jumpBlock()
    window.addEventListener(READING_JUMP_EVENT_ORCH, jumpBlock)
    return () => window.removeEventListener(READING_JUMP_EVENT_ORCH, jumpBlock)
  }, [numPages, openAt, path])

  return scrollToPage
}
