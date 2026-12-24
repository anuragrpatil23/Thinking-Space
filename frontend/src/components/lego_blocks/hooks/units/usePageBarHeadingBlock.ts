import { createContext, useContext, useLayoutEffect, useRef, type RefObject } from 'react'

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

/** A heading's own words: what it says first, without a quieter note beside it (hours, a count, a badge). */
export function headingWordsBlock(heading: Node): string {
  const nodes = [...heading.childNodes]
  const first = nodes.findIndex(node => node.textContent?.trim())
  if (first < 0) return ''
  if (nodes[first].nodeType !== Node.TEXT_NODE) return headingWordsBlock(nodes[first])
  const end = nodes.findIndex((node, at) => at > first && node.nodeType !== Node.TEXT_NODE)
  return nodes.slice(first, end < 0 ? undefined : end).map(node => node.textContent).join('').trim()
}

/** Whether the page was stepped into on the iPhone, from a list. Such a page has one small centred title, in its bar; only a place of its own has a large one. */
export const SteppedIntoContext = createContext(false)

export interface PageBarPlaces { add: (element: Element, kind: 'title' | 'section') => () => void }
export const PageBarContext = createContext<PageBarPlaces | null>(null)

/** For a heading that is not a `HeadingBlock`: put the ref on the words of the page's title, or of a section, and the page's bar names it. */
export function usePageBarHeadingBlock<T extends Element>(kind: 'title' | 'section' | null): RefObject<T> {
  const ref = useRef<T>(null)
  const places = useContext(PageBarContext)
  useLayoutEffect(() => {
    if (kind && ref.current) return places?.add(ref.current, kind)
  }, [kind, places])
  return ref
}
