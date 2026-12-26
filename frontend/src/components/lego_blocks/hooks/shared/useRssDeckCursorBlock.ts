import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useRouteActivityListenerBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'
import { rssSettledCardIndexBlock, rssTraversalStepBlock } from '@/services/lego_blocks/units/rssDeckBlock'
import type { RssUnreadInboxEntryBlock } from '@/services/lego_blocks/units/rssDuplicateBlock'
import type { RssFeedItemBlock } from '@/services/lego_blocks/units/rssFeedBlock'

const cardTopsBlock = (scroller: HTMLElement) => {
  const base = (scroller.children[0] as HTMLElement | undefined)?.offsetTop ?? 0
  return Array.from(scroller.children, card => (card as HTMLElement).offsetTop - base)
}

/** Which card the deck is settled on, read off the cards themselves.
 *
 *  Asks the sections where they are rather than assuming each is exactly one
 *  viewport tall. They are, in CSS — but `clientHeight` is a live measurement
 *  of the window, and iOS changes it mid-scroll when the toolbar collapses.
 *  A section's laid-out top is a fact about the layout and cannot drift. */
function settledCardBlock(scroller: HTMLElement | null, total: number): number | null {
  if (!scroller || scroller.clientHeight === 0 || total === 0) return null
  return Math.min(total - 1, Math.max(0, rssSettledCardIndexBlock(cardTopsBlock(scroller), scroller.scrollTop)))
}

/** One settle per frame: scroll fires far more often than the deck can
 *  meaningfully change, and each settle may mount a card window. */
function useSettleOnScroll(scroller: HTMLElement | null, settle: () => void) {
  useEffect(() => {
    if (!scroller) return
    let frame: number | null = null
    const onScroll = () => {
      frame ??= requestAnimationFrame(() => {
        frame = null
        settle()
      })
    }
    // Once on attach, so the cursor starts on the card actually shown. It
    // commits nothing, but it anchors the first real swipe.
    onScroll()
    scroller.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      scroller.removeEventListener('scroll', onScroll)
      if (frame !== null) cancelAnimationFrame(frame)
    }
  }, [settle, scroller])
}

/* Where the reader is in the reels deck, and what leaving a card has read.
   Geometry, not an IntersectionObserver: iOS drops its callbacks during
   momentum scrolling, and a fast pass left cards unread. */
export function useRssDeckCursorBlock({ entries, onMarkRead }: {
  entries: RssUnreadInboxEntryBlock[]
  onMarkRead: (items: RssFeedItemBlock[]) => void
}): {
  attachScroller: (node: HTMLDivElement | null) => void
  activeIndex: number
  /** Goes to a card without reading anything on the way. */
  jumpTo: (index: number) => void
  /** For a new deck: back to its first card. */
  restart: () => void
  /** Leaving this article does not read it. */
  keepUnread: (id: string) => void
  isKeptUnread: (id: string) => boolean
} {
  const scrollerRef = useRef<HTMLDivElement | null>(null)
  const [scrollerNode, setScrollerNode] = useState<HTMLDivElement | null>(null)
  const attachScroller = useCallback((node: HTMLDivElement | null) => {
    scrollerRef.current = node
    setScrollerNode(node)
  }, [])
  const [activeIndex, setActiveIndex] = useState(0)

  const entriesRef = useRef(entries)
  entriesRef.current = entries
  const indexByIdRef = useRef(new Map<string, number>())
  indexByIdRef.current = useMemo(() => new Map(entries.map((entry, index) => [entry.item.id, index])), [entries])

  /** The card we were last settled on, held by ID: the deck grows while it is
   *  being read and is ordered by date, so an index comes to name a DIFFERENT
   *  article, and the wrong cards would be marked. The index is only for before
   *  the first settle, or when that article has left the deck. */
  const lastRef = useRef<{ id: string | null; index: number }>({ id: null, index: 0 })
  const rest = useCallback((index: number) => {
    lastRef.current = { id: entriesRef.current[index]?.item.id ?? null, index }
  }, [])
  const cursorIndex = useCallback((): number => {
    const { id, index } = lastRef.current
    return (id === null ? undefined : indexByIdRef.current.get(id)) ?? index
  }, [])
  /** Set while a jump is in flight, so calendar and skip-to-unread move the
   *  reader without reading anything on the way. */
  const navigatingRef = useRef(false)
  /** A new object for every jump, so one to the card already shown ends too. */
  const [jump, setJump] = useState<{ to: number } | null>(null)

  // Articles the reader explicitly put back to unread — leaving such a card
  // must not immediately undo the undo. Nothing else may veto a mark.
  const keptUnreadRef = useRef(new Set<string>())
  const onMarkReadRef = useRef(onMarkRead)
  onMarkReadRef.current = onMarkRead

  /** Reads the cards just left behind, [from, to). Called with everything passed
   *  in one scroll, so a fast flick over several cards is still a single write. */
  const commitSpan = useCallback((from: number, to: number) => {
    const left = entriesRef.current.slice(from, to).map(entry => entry.item).filter(item => !keptUnreadRef.current.has(item.id))
    if (left.length > 0) onMarkReadRef.current(left)
  }, [])

  const jumpTo = useCallback((index: number) => {
    navigatingRef.current = true
    rest(index)
    setActiveIndex(index)
    setJump({ to: index })
  }, [rest])

  const restart = useCallback(() => {
    // Indices no longer point at the same articles, so the traversal restarts
    // rather than carrying a stale cursor that would mark the wrong span.
    navigatingRef.current = true
    lastRef.current = { id: null, index: 0 }
    setActiveIndex(0)
    scrollerRef.current?.scrollTo({ top: 0 })
  }, [])

  useEffect(() => {
    if (!jump) return
    const go = () => {
      const scroller = scrollerRef.current
      const top = scroller && cardTopsBlock(scroller)[jump.to]
      if (scroller && typeof top === 'number') scroller.scrollTop = top
    }
    go()
    // A jump that lands where we already were fires no scroll event, which
    // would leave `navigating` armed and swallow the next real swipe's read.
    // And once more: a deck shown again takes the strip under the clock back
    // only now, and its cards grow by it.
    requestAnimationFrame(() => {
      go()
      navigatingRef.current = false
    })
  }, [jump])

  /** Hidden under the article opened from it, the deck stands still: its cards
   *  change height with the strip under the clock, and articles arrive, and
   *  neither is the reader moving. Shown again, it goes to the card it was on. */
  const shown = useRouteActivityListenerBlock(isShown => { if (isShown) jumpTo(cursorIndex()) })

  const settle = useCallback(() => {
    if (!shown.current) return
    const index = settledCardBlock(scrollerRef.current, entriesRef.current.length)
    if (index === null) return
    // One index drives both what is shown and what is read. Every frame, so the
    // next card is mounted before it is needed.
    setActiveIndex(index)
    const step = rssTraversalStepBlock(cursorIndex(), index, navigatingRef.current)
    navigatingRef.current = false
    if (step.commitTo > step.commitFrom) commitSpan(step.commitFrom, step.commitTo)
    rest(step.nextCursor)
  }, [commitSpan, cursorIndex, rest, shown])

  // Leaving the deck is leaving the current card. Without this the last article
  // of every session would stay unread.
  useEffect(() => () => {
    const index = cursorIndex()
    commitSpan(index, index + 1)
  }, [commitSpan, cursorIndex])

  /** Articles arriving is not the reader moving. A fetch shifts every card, and
   *  the next settle would read the whole delivery as passed over. So a change
   *  in the deck's COMPOSITION re-bases the cursor onto whatever is now on
   *  screen, committing nothing. Done here rather than by arming a flag for the
   *  next settle: if no scroll follows, a flag would sit armed and swallow the
   *  reader's next genuine swipe. */
  const deckSizeRef = useRef(0)
  useLayoutEffect(() => {
    if (entries.length === deckSizeRef.current) return
    deckSizeRef.current = entries.length
    if (!shown.current) return
    const index = settledCardBlock(scrollerRef.current, entries.length)
    if (index !== null) rest(index)
  }, [entries, rest, shown])

  useSettleOnScroll(scrollerNode, settle)

  const keepUnread = useCallback((id: string) => { keptUnreadRef.current.add(id) }, [])
  const isKeptUnread = useCallback((id: string) => keptUnreadRef.current.has(id), [])

  return { attachScroller, activeIndex, jumpTo, restart, keepUnread, isKeptUnread }
}
