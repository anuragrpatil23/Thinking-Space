// Where you were in a note, for Back and Forward.
//
// Every note viewer reports its scroll position as you read; the place is kept
// in memory per file. Arriving at a note by Back or Forward (the history hook
// calls markHistoryArrivalBlock just before it navigates) returns to that place
// once the note has fully rendered. Opening a note any other way (a link, the
// tree, ⌘K) starts at the top, as it always has. A note kept in the background
// draws nothing there, so it too comes back with a new scroller, at the top.

import { useEffect, useLayoutEffect, useRef } from 'react'

const MAX_REMEMBERED = 200
const ARRIVAL_WINDOW_MS = 10_000
const scrollTopByKey = new Map<string, number>()
let historyArrival: { route: string; at: number } | null = null

/** The history hook is about to navigate to `route` by Back or Forward. */
export function markHistoryArrivalBlock(route: string): void {
  historyArrival = { route, at: Date.now() }
}

/** Whether Back or Forward is bringing the reader to a remembered place in `key`. */
export function returnsToPlaceBlock(key: string, matchesRoute: (route: string) => boolean): boolean {
  return historyArrival !== null && Date.now() - historyArrival.at <= ARRIVAL_WINDOW_MS
    && matchesRoute(historyArrival.route) && (scrollTopByKey.get(key) ?? 0) > 0
}

function remember(key: string, top: number): void {
  scrollTopByKey.delete(key)
  scrollTopByKey.set(key, top)
  if (scrollTopByKey.size > MAX_REMEMBERED) {
    const oldest = scrollTopByKey.keys().next().value
    if (oldest !== undefined) scrollTopByKey.delete(oldest)
  }
}

/**
 * `key` names the place (a vault path); `ready` is true while the content is
 * on screen and fully laid out; `matchesRoute` says whether a history route is this place.
 */
export function useScrollMemoryBlock(
  key: string,
  scrollRef: React.RefObject<HTMLElement | null>,
  ready: boolean,
  matchesRoute: (route: string) => boolean,
): void {
  const matchesRef = useRef(matchesRoute)
  matchesRef.current = matchesRoute

  // Only while it is laid out: before, a scroll event is the container resetting, not the reader.
  useEffect(() => {
    const node = scrollRef.current
    if (!node || !ready) return
    let frame = 0
    const onScroll = () => {
      if (frame) return
      frame = requestAnimationFrame(() => {
        frame = 0
        // A hidden viewer reads 0; that is not where the reader was.
        if (node.clientHeight > 0) remember(key, node.scrollTop)
      })
    }
    node.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      node.removeEventListener('scroll', onScroll)
      if (frame) cancelAnimationFrame(frame)
    }
  }, [key, ready, scrollRef])

  // Before the paint, so that the top is not seen first.
  useLayoutEffect(() => {
    if (!ready) return
    const node = scrollRef.current
    const saved = scrollTopByKey.get(key)
    if (!node || saved === undefined || !returnsToPlaceBlock(key, matchesRef.current)) return
    historyArrival = null
    node.scrollTop = saved
    // Late layout (images, diagrams) can move the page under the restored spot:
    // try once more unless the reader has scrolled since.
    const restoredTo = node.scrollTop
    const retry = window.setTimeout(() => {
      if (Math.abs(node.scrollTop - restoredTo) < 2 && Math.abs(node.scrollTop - saved) >= 2) node.scrollTop = saved
    }, 250)
    return () => window.clearTimeout(retry)
  }, [key, ready, scrollRef])
}
