// How tall an open document's header is, and whether scrolling has put it away.

import { useCallback, useLayoutEffect, useRef, useState, type UIEvent } from 'react'
import { flushSync } from 'react-dom'

export function useDocumentHeaderHidingBlock({ hideTopBarInView, showMeta, isEditing, isIosPhone }: {
  hideTopBarInView: boolean
  showMeta: boolean
  isEditing: boolean
  isIosPhone: boolean
}) {
  const chromeContainerRef = useRef<HTMLDivElement | null>(null)
  const lastScrollTopRef = useRef(0)
  const scrollRunRef = useRef(0)
  const [isHeaderHidden, setIsHeaderHidden] = useState(false)
  const [headerHeight, setHeaderHeight] = useState(0)

  // Known before the page is painted, at first and when the header wraps to another height: what
  // stands under it is placed by this number, and would jump a frame later.
  useLayoutEffect(() => {
    const el = chromeContainerRef.current
    if (!el) {
      setHeaderHeight(0)
      return
    }
    if (hideTopBarInView) {
      setHeaderHeight(0)
      return
    }
    setHeaderHeight(el.offsetHeight)
    const ro = new ResizeObserver(() => flushSync(() => setHeaderHeight(el.offsetHeight)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [hideTopBarInView, showMeta, isEditing, isIosPhone])

  // Direction with hysteresis, as the PDF reader does it: hide after a
  // deliberate 24px run down, reveal after 12px up. A per-event flip
  // toggled on trackpad jitter and momentum tails.
  const hideHeaderOnScroll = useCallback((event: UIEvent<HTMLDivElement>) => {
    const top = (event.target as HTMLDivElement).scrollTop
    const delta = top - lastScrollTopRef.current
    lastScrollTopRef.current = top
    if (delta === 0) return
    if (top <= 4) {
      scrollRunRef.current = 0
      setIsHeaderHidden(false)
      return
    }
    const run = scrollRunRef.current
    scrollRunRef.current = Math.sign(delta) === Math.sign(run) ? run + delta : delta
    if (scrollRunRef.current >= 24) setIsHeaderHidden(true)
    else if (scrollRunRef.current <= -12) setIsHeaderHidden(false)
  }, [])

  return { chromeContainerRef, headerHeight, isHeaderHidden, setIsHeaderHidden, hideHeaderOnScroll }
}
