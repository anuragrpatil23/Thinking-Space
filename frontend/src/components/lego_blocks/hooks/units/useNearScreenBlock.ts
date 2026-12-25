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
  const watch = useCallback((element: Element | null) => {
    observer.current?.disconnect()
    if (!element || typeof IntersectionObserver === 'undefined') return
    observer.current = new IntersectionObserver((entries) => {
      if (!entries.some(entry => entry.isIntersecting)) return
      observer.current?.disconnect()
      setNear(true)
    // `scrollMargin` counts in a box that scrolls, `rootMargin` only at the window's edge; where it is not known it loads as it comes in sight.
    }, { rootMargin: NEAR, scrollMargin: NEAR } as IntersectionObserverInit)
    observer.current.observe(element)
  }, [])
  useEffect(() => () => observer.current?.disconnect(), [])
  return { isNear, watch }
}
