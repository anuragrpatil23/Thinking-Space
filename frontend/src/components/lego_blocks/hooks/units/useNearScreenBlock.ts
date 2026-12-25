import { useCallback, useEffect, useRef, useState } from 'react'

/** So far outside its box a thing counts as near: about a screen, read before the person gets there. */
const NEAR = '800px'

/**
 * Whether something has come near the screen: true from the first time on. Give `watch` to it as `ref`.
 * For what costs to load and may never be looked at.
 */
export function useNearScreenBlock(): { isNear: boolean; watch: (element: Element | null) => void } {
  const [isNear, setNear] = useState(() => typeof IntersectionObserver === 'undefined')
  const observer = useRef<IntersectionObserver | null>(null)
  const watched = useRef<Element | null>(null)
  const watch = useCallback((element: Element | null) => {
    watched.current = element
    observer.current?.disconnect()
    observer.current = null
    if (!element || typeof IntersectionObserver === 'undefined') return
    const mine = observer.current = new IntersectionObserver((entries) => {
      if (!entries.some(entry => entry.isIntersecting)) return
      mine.disconnect()
      setNear(true)
    // `scrollMargin` counts in a box that scrolls, `rootMargin` only at the window's edge; where it is not known it loads as it comes in sight.
    }, { rootMargin: NEAR, scrollMargin: NEAR } as IntersectionObserverInit)
    mine.observe(element)
  }, [])
  useEffect(() => {
    // In development React runs this end once and begins again, and does not hand the element over a second time.
    if (watched.current && !observer.current) watch(watched.current)
    return () => { observer.current?.disconnect(); observer.current = null }
  }, [watch])
  return { isNear, watch }
}
