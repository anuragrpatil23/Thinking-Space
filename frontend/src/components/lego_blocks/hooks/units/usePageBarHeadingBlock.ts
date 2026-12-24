import { createContext, useContext, useEffect, useRef, type RefObject } from 'react'

// What a page's heading and the bar on top of it (PageBarBlock) say to each other.

/** The bar's height, 44pt as on the phone. */
export const PAGE_BAR_HEIGHT_BLOCK = 44

export function scrollerOfBlock(from: Element | null): HTMLElement | null {
  for (let at = from?.parentElement ?? null; at; at = at.parentElement) {
    if (/auto|scroll/.test(getComputedStyle(at).overflowY)) return at
  }
  return null
}

/**
 * Says when an element has gone up under a bar at the top of what scrolls it, and when it is back. The watched area
 * reaches endlessly down, so an element that jumps past the whole screen in one step is seen to go as well.
 */
export function watchPassedBlock(scroller: HTMLElement, onPassed: (element: Element, passed: boolean) => void, height: number = PAGE_BAR_HEIGHT_BLOCK): IntersectionObserver | null {
  if (typeof IntersectionObserver === 'undefined') return null
  return new IntersectionObserver((entries) => {
    for (const { target, isIntersecting, boundingClientRect: box, rootBounds } of entries) {
      // A page put away behind another has no size: what it said last still holds.
      if (box.width === 0 && box.height === 0) continue
      onPassed(target, !isIntersecting && box.bottom <= (rootBounds?.top ?? 0) + 1)
    }
  }, { root: scroller, rootMargin: `-${height}px 0px 1000000px 0px` })
}

export interface PageBarPlaces { add: (element: Element, kind: 'title' | 'section') => () => void }
export const PageBarContext = createContext<PageBarPlaces | null>(null)

/** For a heading that is not a `HeadingBlock`: put the ref on the words of the page's title, or of a section, and the page's bar names it. */
export function usePageBarHeadingBlock<T extends Element>(kind: 'title' | 'section' | null): RefObject<T> {
  const ref = useRef<T>(null)
  const places = useContext(PageBarContext)
  useEffect(() => {
    if (kind && ref.current) return places?.add(ref.current, kind)
  }, [kind, places])
  return ref
}
