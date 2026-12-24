import { useEffect, useRef, useState, type RefObject } from 'react'
import type { RssFeedItemBlock } from '@/services/lego_blocks/units/rssFeedBlock'

const VIEW_RATIO = 0.6
const VIEW_DWELL_MS = 900

/**
 * Whether one card of the timeline was seen, and whether it was marked read. Seen: 60% of it on the screen for 0.9
 * seconds. Marked: by its button, a moment after the press, so that a second press takes it back before it is written.
 */
export function useRssCardReadBlock({ cardRef, item, autoViewSuppressed, onViewed, onMarkRead, onUnmarkRead }: {
  cardRef: RefObject<HTMLElement | null>
  item: RssFeedItemBlock
  /** True once the reader has put this article back to unread — stops the
   *  auto-view observer from immediately undoing that. */
  autoViewSuppressed: boolean
  onViewed: () => void
  onMarkRead: () => void
  onUnmarkRead: () => void
}) {
  const timerRef = useRef<number | null>(null)
  const markReadTimerRef = useRef<number | null>(null)
  const [viewedDuringVisit, setViewedDuringVisit] = useState(false)
  const [markedRead, setMarkedRead] = useState(false)
  // The list hands over new functions each time it redraws. Read from here, a redraw starts no timer over.
  const answers = useRef({ onViewed, onMarkRead })
  useEffect(() => { answers.current = { onViewed, onMarkRead } })

  // A mark still waiting when the card goes (scrolled away, the page left) is written, not dropped.
  useEffect(() => () => {
    if (markReadTimerRef.current === null) return
    window.clearTimeout(markReadTimerRef.current)
    markReadTimerRef.current = null
    answers.current.onMarkRead()
  }, [])

  useEffect(() => {
    if (autoViewSuppressed || item.viewedAt || item.dismissedAt || !cardRef.current || typeof IntersectionObserver === 'undefined') return
    const node = cardRef.current
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && entry.intersectionRatio >= VIEW_RATIO) {
        if (timerRef.current === null) timerRef.current = window.setTimeout(() => {
          timerRef.current = null
          setViewedDuringVisit(true)
          answers.current.onViewed()
        }, VIEW_DWELL_MS)
      } else if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current)
        timerRef.current = null
      }
    }, { threshold: [VIEW_RATIO] })
    observer.observe(node)
    return () => {
      observer.disconnect()
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }, [cardRef, autoViewSuppressed, item.viewedAt, item.dismissedAt])

  const wasViewed = Boolean(item.viewedAt || viewedDuringVisit)
  // Only an EXPLICIT dismissal counts as "handled". Auto-view fires ~900ms after
  // a card is 60% on screen — i.e. while the reader is still looking at it — so
  // letting it flip the button and recede the card made every scroll feel like
  // something was being done to the list. Undo stays reachable: on an
  // auto-viewed article the first tap dismisses it, the second puts it back to
  // unread (unmark clears both timestamps).
  const isMarkedRead = markedRead || Boolean(item.dismissedAt)

  const toggleMarkRead = () => {
    // Cancel a mark that hasn't committed yet, so a quick double-tap is a no-op
    // rather than a write followed by an undo.
    if (markReadTimerRef.current !== null) {
      window.clearTimeout(markReadTimerRef.current)
      markReadTimerRef.current = null
      setMarkedRead(false)
      return
    }
    if (isMarkedRead) {
      setMarkedRead(false)
      setViewedDuringVisit(false)
      onUnmarkRead()
      return
    }
    setMarkedRead(true)
    markReadTimerRef.current = window.setTimeout(() => {
      markReadTimerRef.current = null
      answers.current.onMarkRead()
    }, 360)
  }

  return { wasViewed, isMarkedRead, toggleMarkRead }
}
