import { useEffect } from 'react'
import { readPlaceBlock, returnToPlaceBlock, type HeldPlaceBlock } from '@/components/lego_blocks/units/heldPlaceBlock'
import { subscribeTextGrowthBlock } from '@/services/lego_blocks/units/systemTextSizeBlock'

const SCROLL_ENDS_MS = 150
/** At once, after the layout has followed the new width (uiLayoutOrch), and after what draws late (the editor's lines). */
const RETURNS_MS = [0, 200, 600]
/** The list and the page beside it, and one or two behind. */
const MOST_PLACES = 4

/** On an iPhone and iPad: what is read stays in view when the width or the system's text size changes. */
export function useHoldReadingPlaceBlock(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return
    const places = new Map<HTMLElement, HeldPlaceBlock>()
    const ended = new Map<HTMLElement, number>()
    let returns: number[] = []
    let width = window.innerWidth

    const remember = (scroller: HTMLElement) => {
      ended.delete(scroller)
      places.delete(scroller)
      const place = readPlaceBlock(scroller)
      if (place) places.set(scroller, place)
      for (const one of places.keys()) if (!one.isConnected || places.size > MOST_PLACES) places.delete(one)
    }
    const onScroll = (event: Event) => {
      const scroller = event.target
      // While a place is being returned to, the scrolling is this hook's own, or the browser's
      if (!(scroller instanceof HTMLElement) || returns.length > 0) return
      window.clearTimeout(ended.get(scroller))
      ended.set(scroller, window.setTimeout(() => {
        // The width has changed already, and its event is still to come: what stands there now is not what was read
        if (window.innerWidth === width) remember(scroller)
      }, SCROLL_ENDS_MS))
    }
    const stop = () => {
      returns.forEach(window.clearTimeout)
      returns = []
    }
    const hold = () => {
      stop()
      ended.forEach(timer => window.clearTimeout(timer))
      ended.clear()
      if (places.size === 0) return
      returns = RETURNS_MS.map((after, at) => window.setTimeout(() => {
        places.forEach(returnToPlaceBlock)
        if (at === RETURNS_MS.length - 1) returns = []
      }, after))
    }
    const onResize = () => {
      if (window.innerWidth === width) return // the keyboard
      width = window.innerWidth
      hold()
    }
    document.addEventListener('scroll', onScroll, { capture: true, passive: true })
    window.addEventListener('resize', onResize)
    // A finger on the page has the last word
    window.addEventListener('touchstart', stop, { capture: true, passive: true })
    window.addEventListener('wheel', stop, { capture: true, passive: true })
    const unsubscribe = subscribeTextGrowthBlock(hold)
    return () => {
      stop()
      ended.forEach(timer => window.clearTimeout(timer))
      document.removeEventListener('scroll', onScroll, { capture: true })
      window.removeEventListener('resize', onResize)
      window.removeEventListener('touchstart', stop, { capture: true })
      window.removeEventListener('wheel', stop, { capture: true })
      unsubscribe()
    }
  }, [enabled])
}
