import { useEffect, type MutableRefObject } from 'react'

const HANDS = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const

/* Scroll direction with hysteresis: the title hides after a deliberate
   run of downward scroll and returns after a shorter run upward. A per-event
   threshold flipped on trackpad jitter and on the reversal at the tail of a
   momentum scroll. Revealing is the cheaper mistake, so it needs less
   travel. Opening at the remembered place, or at a mark, scrolls too, and is
   not the reader: the name stays until a hand has been on the app. A pinch
   moves scrollTop as part of re-anchoring the zoom; that is not the reader
   scrolling either. */
export function useScrollHidesTitleBlock({ viewportRef, gestureActiveRef, ownScrollUntilRef, onChromeHiddenChange }: {
  viewportRef: MutableRefObject<HTMLElement | null>
  /** A pinch is under way. */
  gestureActiveRef: MutableRefObject<boolean>
  /** Until this time (performance.now) the viewer is moving the page itself. */
  ownScrollUntilRef: MutableRefObject<number>
  onChromeHiddenChange?: (hidden: boolean) => void
}): void {
  useEffect(() => {
    const viewport = viewportRef.current
    if (!viewport || !onChromeHiddenChange) return
    const HIDE_AFTER_PX = 24
    const REVEAL_AFTER_PX = 12
    let last = viewport.scrollTop
    let run = 0
    let hidden = false
    let handSeen = false
    const onHandBlock = () => { handSeen = true; stopWatchingBlock() }
    const stopWatchingBlock = () => HANDS.forEach((name) => window.removeEventListener(name, onHandBlock, true))
    HANDS.forEach((name) => window.addEventListener(name, onHandBlock, { capture: true, passive: true }))
    const setHiddenBlock = (next: boolean) => {
      if (next === hidden) return
      hidden = next
      onChromeHiddenChange(next)
    }
    const onScrollBlock = () => {
      const top = viewport.scrollTop
      const delta = top - last
      last = top
      if (!handSeen || gestureActiveRef.current || delta === 0 || performance.now() < ownScrollUntilRef.current) return
      if (top <= 4) {
        run = 0
        setHiddenBlock(false)
        return
      }
      /* A change of direction starts a new run. */
      run = Math.sign(delta) === Math.sign(run) ? run + delta : delta
      if (run >= HIDE_AFTER_PX) setHiddenBlock(true)
      else if (run <= -REVEAL_AFTER_PX) setHiddenBlock(false)
    }
    viewport.addEventListener('scroll', onScrollBlock, { passive: true })
    return () => {
      viewport.removeEventListener('scroll', onScrollBlock)
      stopWatchingBlock()
      if (hidden) onChromeHiddenChange(false)
    }
  }, [gestureActiveRef, onChromeHiddenChange, ownScrollUntilRef, viewportRef])
}
