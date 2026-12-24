import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import type { RssTimelineDayGroupBlock } from '@/services/lego_blocks/units/rssDayBlock'
import type { RssFeedItemBlock } from '@/services/lego_blocks/units/rssFeedBlock'
import { pickRssTimelineAnchorBlock } from '@/services/lego_blocks/units/rssRowsBlock'

const INITIAL_CARD_COUNT = 12
const CARD_PAGE_SIZE = 8

const SCROLL_ANCHOR_KEY = 'ltm-rss-timeline-anchor'
/** How long after mount we keep trying to land on the saved anchor. Cached
 *  backlog pages stream in for a few seconds, so the anchor article often is
 *  not in the list yet on the first render. */
const ANCHOR_RESTORE_WINDOW_MS = 15_000

/** Where the reader was, expressed as an article rather than a pixel offset.
 *  Card heights change as the backlog hydrates, so a raw scrollTop would land
 *  somewhere else entirely by the time the list settles. */
export interface RssTimelinePlaceBlock {
  sourceId: string
  itemId: string
  /** Distance from the scroller's top edge to the anchor card's top edge.
   *  Negative once the card is partly scrolled past. */
  offset: number
}

export function readRssTimelinePlaceBlock(): RssTimelinePlaceBlock | null {
  try {
    const raw = sessionStorage.getItem(SCROLL_ANCHOR_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<RssTimelinePlaceBlock>
    if (typeof parsed?.itemId === 'string' && typeof parsed.sourceId === 'string' && typeof parsed.offset === 'number') {
      return { sourceId: parsed.sourceId, itemId: parsed.itemId, offset: parsed.offset }
    }
  } catch { /* storage is optional */ }
  return null
}

function writeRssTimelinePlace(anchor: RssTimelinePlaceBlock | null): void {
  try {
    if (anchor) sessionStorage.setItem(SCROLL_ANCHOR_KEY, JSON.stringify(anchor))
    else sessionStorage.removeItem(SCROLL_ANCHOR_KEY)
  } catch { /* storage is optional */ }
}

/**
 * Where the reader is in the timeline and how many of its cards are drawn: more as they scroll, enough to land on the
 * article they left from (`initialPlace`), and enough to jump to a day.
 */
export function useRssTimelinePlaceBlock({ scrollerRef, entries, sourceId, initialPlace }: {
  scrollerRef: RefObject<HTMLDivElement | null>
  entries: { item: RssFeedItemBlock }[]
  sourceId: string
  initialPlace: RssTimelinePlaceBlock | null
}) {
  // Deliberately NOT reset when `entries` grows. Cached backlog pages stream in
  // for seconds after open, and shrinking the window mid-scroll both truncates
  // the list under the reader and clamps scrollTop back to the top.
  const [renderedCount, setRenderedCount] = useState(INITIAL_CARD_COUNT)
  const loadMoreRef = useRef<HTMLDivElement | null>(null)
  const cardNodesRef = useRef(new Map<string, HTMLElement>())
  const pendingAnchorRef = useRef<RssTimelinePlaceBlock | null>(initialPlace)
  const anchorDeadlineRef = useRef(Date.now() + ANCHOR_RESTORE_WINDOW_MS)
  const anchorFrameRef = useRef<number | null>(null)

  /** Another source was chosen: the one moment the old anchor is meaningless. */
  const startOver = useCallback(() => {
    pendingAnchorRef.current = null
    writeRssTimelinePlace(null)
    setRenderedCount(INITIAL_CARD_COUNT)
    scrollerRef.current?.scrollTo({ top: 0 })
  }, [scrollerRef])

  const registerCardNode = useCallback((itemId: string, node: HTMLElement | null) => {
    if (node) cardNodesRef.current.set(itemId, node)
    else cardNodesRef.current.delete(itemId)
  }, [])

  // Record the top-most on-screen card on every settled scroll frame.
  const handleScroll = useCallback(() => {
    if (anchorFrameRef.current !== null) return
    anchorFrameRef.current = window.requestAnimationFrame(() => {
      anchorFrameRef.current = null
      const scroller = scrollerRef.current
      if (!scroller) return
      if (scroller.scrollTop <= 0) {
        writeRssTimelinePlace(null)
        return
      }
      const scrollerTop = scroller.getBoundingClientRect().top
      const cards = [...cardNodesRef.current].map(([itemId, node]) => {
        const rect = node.getBoundingClientRect()
        return { itemId, top: rect.top, bottom: rect.bottom }
      })
      const best = pickRssTimelineAnchorBlock(scrollerTop, cards)
      writeRssTimelinePlace(best ? { sourceId, ...best } : null)
    })
  }, [scrollerRef, sourceId])

  useEffect(() => () => {
    if (anchorFrameRef.current !== null) window.cancelAnimationFrame(anchorFrameRef.current)
  }, [])

  // Pull the anchor into the rendered window; it is usually well past the first
  // page, and it cannot be scrolled to while it is not in the DOM.
  const anchorIndex = pendingAnchorRef.current
    ? entries.findIndex(entry => entry.item.id === pendingAnchorRef.current?.itemId)
    : -1
  useEffect(() => {
    if (anchorIndex >= renderedCount) setRenderedCount(anchorIndex + CARD_PAGE_SIZE)
  }, [anchorIndex, renderedCount])

  // Runs on every render until it lands (or the window closes), because the
  // anchor card appears only once its backlog page has hydrated.
  useLayoutEffect(() => {
    const anchor = pendingAnchorRef.current
    if (!anchor) return
    if (Date.now() > anchorDeadlineRef.current) {
      pendingAnchorRef.current = null
      return
    }
    const scroller = scrollerRef.current
    const node = cardNodesRef.current.get(anchor.itemId)
    if (!scroller || !node) return
    scroller.scrollTop += (node.getBoundingClientRect().top - scroller.getBoundingClientRect().top) - anchor.offset
    pendingAnchorRef.current = null
  })

  useEffect(() => {
    if (!loadMoreRef.current || renderedCount >= entries.length || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) setRenderedCount(current => Math.min(current + CARD_PAGE_SIZE, entries.length))
    }, { rootMargin: '900px' })
    observer.observe(loadMoreRef.current)
    return () => observer.disconnect()
  }, [renderedCount, entries.length])

  const dayHeaderNodesRef = useRef(new Map<string, HTMLElement>())
  const pendingJumpKeyRef = useRef<string | null>(null)

  const registerDayHeader = useCallback((key: string, node: HTMLElement | null) => {
    if (node) dayHeaderNodesRef.current.set(key, node)
    else dayHeaderNodesRef.current.delete(key)
  }, [])

  const jumpToDay = useCallback((group: RssTimelineDayGroupBlock) => {
    // Same constraint as the scroll-anchor restore: the target must be in the
    // DOM before it can be scrolled to, and the window only ever grows.
    setRenderedCount(current => Math.max(current, group.firstIndex + CARD_PAGE_SIZE))
    pendingJumpKeyRef.current = group.key
  }, [])

  // Runs after render until the target day header exists.
  useLayoutEffect(() => {
    const key = pendingJumpKeyRef.current
    if (!key) return
    const node = dayHeaderNodesRef.current.get(key)
    const scroller = scrollerRef.current
    if (!node || !scroller) return
    scroller.scrollTop += node.getBoundingClientRect().top - scroller.getBoundingClientRect().top
    pendingJumpKeyRef.current = null
  })

  return { renderedCount, loadMoreRef, registerCardNode, registerDayHeader, handleScroll, startOver, jumpToDay }
}
