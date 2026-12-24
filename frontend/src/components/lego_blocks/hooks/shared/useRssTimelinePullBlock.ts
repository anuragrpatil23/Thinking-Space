import { useCallback, useRef, useState, type RefObject, type TouchEvent } from 'react'

/** Pull-to-refresh: how far the finger must travel past the top edge to arm a
 *  refresh, and how much of that travel the indicator actually shows. The
 *  divisor is the usual rubber-band resistance — the indicator lags the finger
 *  so the gesture feels weighted rather than twitchy. */
const PULL_TRIGGER_PX = 72
const PULL_RESISTANCE = 2.2
export const RSS_PULL_MAX_PX_BLOCK = 96

/** Pulled this far, a release refreshes. */
export const RSS_PULL_ARMED_PX_BLOCK = PULL_TRIGGER_PX / PULL_RESISTANCE

/** Pulling the timeline down at its top to refresh it: how far it is pulled, and what the list listens to. */
export function useRssTimelinePullBlock(scrollerRef: RefObject<HTMLDivElement | null>, onRefresh: () => void) {
  // Pull-to-refresh. Deliberately does not preventDefault: iOS rubber-bands the
  // scroller itself, and the indicator rides along with that motion, which is
  // what makes it feel native rather than like a web widget.
  const pullStartYRef = useRef<number | null>(null)
  const [pullDistance, setPullDistance] = useState(0)

  const handleTouchStart = useCallback((event: TouchEvent<HTMLDivElement>) => {
    const scroller = scrollerRef.current
    pullStartYRef.current = scroller && scroller.scrollTop <= 0
      ? event.touches[0]?.clientY ?? null
      : null
  }, [scrollerRef])

  const handleTouchMove = useCallback((event: TouchEvent<HTMLDivElement>) => {
    const startY = pullStartYRef.current
    if (startY === null) return
    const scroller = scrollerRef.current
    // The reader scrolled back into the list — this is no longer a pull.
    if (scroller && scroller.scrollTop > 0) {
      pullStartYRef.current = null
      setPullDistance(0)
      return
    }
    const delta = (event.touches[0]?.clientY ?? startY) - startY
    setPullDistance(delta <= 0 ? 0 : Math.min(delta / PULL_RESISTANCE, RSS_PULL_MAX_PX_BLOCK))
  }, [scrollerRef])

  const handleTouchEnd = useCallback(() => {
    if (pullStartYRef.current !== null && pullDistance >= RSS_PULL_ARMED_PX_BLOCK) onRefresh()
    pullStartYRef.current = null
    setPullDistance(0)
  }, [pullDistance, onRefresh])

  return {
    pullDistance,
    pullHandlers: { onTouchStart: handleTouchStart, onTouchMove: handleTouchMove, onTouchEnd: handleTouchEnd, onTouchCancel: handleTouchEnd },
  }
}
