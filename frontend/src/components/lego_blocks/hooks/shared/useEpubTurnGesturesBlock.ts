import { useCallback, useEffect, useRef, type MutableRefObject } from 'react'
import { isTouchPhoneBlock } from '@/components/lego_blocks/units/epubPageFlipBlock'
import type { EpubReaderPrefsBlock } from '@/services/lego_blocks/units/epubReaderBlock'
import type { View } from '@/vendor/foliate-js/view.js'

/* Two-finger swipe (or wheel) turns one page per gesture. A gesture is a run of
   wheel events with no gap longer than this; the momentum tail after a turn
   belongs to the same gesture, so a flick never turns several pages. */
const PAGE_TURN_GESTURE_GAP_MS_BLOCK = 220
const PAGE_TURN_TRAVEL_PX_BLOCK = 40
/* A finger has to travel this far sideways before a swipe turns the page. */
const PAGE_TURN_SWIPE_PX_BLOCK = 36

export const EPUB_TOUCH_EVENTS_BLOCK = ['touchstart', 'touchmove', 'touchend', 'touchcancel'] as const

/* Turning a book's pages by trackpad and by finger. Listens on the desk; the
   pages are iframes, so the reader hands on what happens inside them. */
export function useEpubTurnGesturesBlock({ deskRef, viewRef, flowRef, turnPage }: {
  deskRef: MutableRefObject<HTMLElement | null>
  viewRef: MutableRefObject<View | null>
  flowRef: MutableRefObject<EpubReaderPrefsBlock['flow']>
  /** The same function for as long as the reader is there. */
  turnPage: (direction: 1 | -1) => void
}): {
  onWheel: (event: WheelEvent) => void
  onSwipe: (event: TouchEvent) => void
} {
  const turnRef = useRef({ travel: 0, locked: false, lastAt: 0 })
  const onWheel = useCallback((event: WheelEvent) => {
    if (flowRef.current !== 'paginated' || event.ctrlKey) return
    event.preventDefault()
    const turn = turnRef.current
    const now = performance.now()
    if (now - turn.lastAt > PAGE_TURN_GESTURE_GAP_MS_BLOCK) {
      turn.travel = 0
      turn.locked = false
    }
    turn.lastAt = now
    if (turn.locked) return
    turn.travel += Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY
    if (Math.abs(turn.travel) < PAGE_TURN_TRAVEL_PX_BLOCK) return
    turn.locked = true
    turnPage(turn.travel > 0 ? 1 : -1)
  }, [flowRef, turnPage])

  /* A swipe turns one page with the leaf. foliate's own touch handling drags
     the page strip under the finger and snaps it, which is a slide, not a
     turn; where the leaf plays, the swipe is taken here first (capture) and
     foliate never sees it. Everything else stays foliate's: scrolled reading,
     right-to-left books, phones, and two fingers (pinch). */
  const swipeRef = useRef<{ x: number; y: number; turned: boolean } | null>(null)
  const onSwipe = useCallback((event: TouchEvent) => {
    const view = viewRef.current
    const rtl = (view?.book as { dir?: string } | undefined)?.dir === 'rtl'
    const zoomed = (window.visualViewport?.scale ?? 1) > 1
    if (flowRef.current !== 'paginated' || rtl || zoomed || isTouchPhoneBlock() || event.touches.length > 1) {
      swipeRef.current = null
      return
    }
    event.stopPropagation()
    const touch = event.changedTouches[0]
    if (event.type === 'touchstart') {
      swipeRef.current = touch ? { x: touch.screenX, y: touch.screenY, turned: false } : null
      return
    }
    const swipe = swipeRef.current
    if (event.type !== 'touchmove') {
      swipeRef.current = null
      return
    }
    if (!swipe || !touch) return
    const dx = swipe.x - touch.screenX
    const dy = swipe.y - touch.screenY
    /* A paged book does not scroll, in either direction: a drag on it must
       not pan the app page behind (foliate cancelled every move too). */
    if (event.cancelable) event.preventDefault()
    if (swipe.turned || Math.abs(dx) < PAGE_TURN_SWIPE_PX_BLOCK || Math.abs(dx) < Math.abs(dy) * 1.5) return
    swipe.turned = true
    turnPage(dx > 0 ? 1 : -1)
  }, [flowRef, turnPage, viewRef])

  useEffect(() => {
    const desk = deskRef.current
    if (!desk) return
    desk.addEventListener('wheel', onWheel, { passive: false })
    for (const type of EPUB_TOUCH_EVENTS_BLOCK) desk.addEventListener(type, onSwipe, { capture: true, passive: false })
    return () => {
      desk.removeEventListener('wheel', onWheel)
      for (const type of EPUB_TOUCH_EVENTS_BLOCK) desk.removeEventListener(type, onSwipe, { capture: true })
    }
  }, [deskRef, onSwipe, onWheel])

  return { onWheel, onSwipe }
}
