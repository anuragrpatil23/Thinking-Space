import { useEffect, useRef, useState, type RefObject } from 'react'

// Pull down at the top of a list to refresh it, as in Mail. It listens to the
// finger only while it touches the list: no timer and no polling (ENERGY.md).
// On the iPhone the list's own rubber band moves the page; this only measures
// the pull, so the caller draws a small indicator. `pull` runs from 0 to 1 and
// reaches 1 where a release refreshes.

const PULL_DISTANCE = 72

export function usePullToRefreshBlock(scrollerRef: RefObject<HTMLElement | null>, onRefresh: () => void, enabled = true): { pull: number } {
  const [pull, setPull] = useState(0)
  const onRefreshRef = useRef(onRefresh)
  onRefreshRef.current = onRefresh

  useEffect(() => {
    const scroller = scrollerRef.current
    if (!scroller || !enabled) return
    let startY: number | null = null
    let startX = 0
    let distance = 0
    const onStart = (event: TouchEvent) => {
      startY = scroller.scrollTop <= 0 && event.touches.length === 1 ? event.touches[0].clientY : null
      startX = event.touches[0]?.clientX ?? 0
      distance = 0
    }
    const onMove = (event: TouchEvent) => {
      if (startY === null) return
      distance = event.touches[0].clientY - startY
      // A sideways drag is a swipe on a row, not a pull
      const sideways = Math.abs(event.touches[0].clientX - startX) > Math.abs(distance)
      if (distance <= 0 || sideways || scroller.scrollTop > 0) { distance = 0; setPull(0); return }
      setPull(Math.min(1, distance / PULL_DISTANCE))
    }
    const onEnd = () => {
      if (startY !== null && distance >= PULL_DISTANCE) onRefreshRef.current()
      startY = null
      distance = 0
      setPull(0)
    }
    scroller.addEventListener('touchstart', onStart, { passive: true })
    scroller.addEventListener('touchmove', onMove, { passive: true })
    scroller.addEventListener('touchend', onEnd)
    scroller.addEventListener('touchcancel', onEnd)
    return () => {
      scroller.removeEventListener('touchstart', onStart)
      scroller.removeEventListener('touchmove', onMove)
      scroller.removeEventListener('touchend', onEnd)
      scroller.removeEventListener('touchcancel', onEnd)
    }
  }, [scrollerRef, enabled])

  return { pull }
}
