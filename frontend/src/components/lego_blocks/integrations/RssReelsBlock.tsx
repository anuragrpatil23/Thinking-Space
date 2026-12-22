import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { CalendarDays, Check, ChevronLeft, ChevronRight } from 'lucide-react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import {
  buildRssDeckEntriesBlock,
  buildRssTimelineDayGroupsBlock,
  buildRssCalendarWeeksBlock,
  rssDayDateLabelBlock,
  rssDeckDayCountsBlock,
  rssMonthLabelBlock,
  rssMonthOfDayKeyBlock,
  rssSettledCardIndexBlock,
  rssTraversalStepBlock,
  rssItemDayKeyBlock,
  type RssFeedItemBlock,
  type RssDeckFilterBlock,
  type RssFeedResultBlock,
} from '@/services/lego_blocks/units/rssFeedBlock'
import { EmptyStateBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import { WorkspaceSegmentedBlock } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import RssReelCardBlock from './RssReelCardBlock'
import { cn } from '@/lib/utils'

/** How many cards either side of the active one stay mounted. Every card is a
 *  full viewport with a full-bleed image, so an unwindowed list is the exact
 *  shape IOS-MEMORY.md warns about — decoded bitmaps for the whole backlog is
 *  a WebContent kill, not a slow scroll. Two is enough that a fast flick never
 *  lands on an unmounted card. */
const WINDOW_RADIUS = 2

const DECK_FILTER_KEY = 'ltm-rss-reels-filter'
const DECK_SOURCES_KEY = 'ltm-rss-reels-sources'

const WEEKDAY_LABELS = ['S', 'M', 'T', 'W', 'T', 'F', 'S']

interface RssReelsBlockProps {
  feeds: RssFeedResultBlock[]
  loadingFeedIds: Set<string>
  /** Tag vocabulary from RSS preferences — the chips the card offers. */
  presetTags: string[]
  tagColors: Record<string, string>
  onOpen: (item: RssFeedItemBlock) => void
  onMarkRead: (items: RssFeedItemBlock[]) => void
  onUnmarkRead: (item: RssFeedItemBlock) => void
  onToggleSaved: (item: RssFeedItemBlock) => void
  onToggleTag: (item: RssFeedItemBlock, tag: string) => void
  /** The deck runs under the status bar (iPhone): the date bar floats over
   *  the card instead of sitting above it as a solid strip. */
  fullBleed?: boolean
  /** The panel's controls, carried in the floating date bar when full-bleed. */
  headerActions?: ReactNode
}

/**
 * Full-screen, one-article-per-card vertical deck — the "reels" reading mode.
 *
 * The point is not the aesthetic: it is that read state stops being a guess.
 * The timeline infers a read from a 60%-visibility dwell timer, which is
 * ambiguous enough that it needs unmark-suppression machinery to stay honest.
 * Here a card owns the whole viewport, so *advancing past it* is an
 * unambiguous disposition — the article was on screen alone, and the reader
 * chose to leave. Nothing is marked while a card is centred; the mark is made
 * for the card you just left.
 */
export default function RssReelsBlock({
  fullBleed = false,
  headerActions,
  feeds,
  loadingFeedIds,
  presetTags,
  tagColors,
  onOpen,
  onMarkRead,
  onUnmarkRead,
  onToggleSaved,
  onToggleTag,
}: RssReelsBlockProps) {
  const scrollerRef = useRef<HTMLDivElement | null>(null)
  const [scrollerNode, setScrollerNode] = useState<HTMLDivElement | null>(null)
  const attachScroller = useCallback((node: HTMLDivElement | null) => {
    scrollerRef.current = node
    setScrollerNode(node)
  }, [])
  const [activeIndex, setActiveIndex] = useState(0)

  const [filter, setFilter] = useState<RssDeckFilterBlock>(() => {
    try {
      const saved = localStorage.getItem(DECK_FILTER_KEY)
      if (saved === 'all' || saved === 'unread') return saved
    } catch { /* storage is optional */ }
    return 'all'
  })

  // Membership is an ADMISSION SET, not a live predicate. Once an article is in
  // the deck it stays until the filter changes, so reading a card never removes
  // it from under the reader — the old deck was `unread ∪ read-this-session`,
  // which is neither a stable stack nor a true unread pile, and its size meant
  // nothing. Admission also has to be incremental: cached backlog pages stream
  // in for seconds after open, and a snapshot taken at mount would miss them.
  const admittedRef = useRef<Set<string>>(new Set())
  const [admissionTick, setAdmissionTick] = useState(0)

  // Source filter. Empty means every source — an explicit "all" member would
  // have to be kept in sync as feeds come and go.
  const [selectedSources, setSelectedSources] = useState<Set<string>>(() => {
    try {
      const raw = localStorage.getItem(DECK_SOURCES_KEY)
      if (raw) return new Set(JSON.parse(raw) as string[])
    } catch { /* storage is optional */ }
    return new Set()
  })

  const sources = useMemo(
    () => feeds.map(feed => ({ id: feed.feedId, title: feed.feedTitle })),
    [feeds],
  )

  const allEntries = useMemo(() => {
    return buildRssDeckEntriesBlock(feeds, selectedSources)
  }, [feeds, selectedSources])

  useEffect(() => {
    let admittedAny = false
    for (const entry of allEntries) {
      if (admittedRef.current.has(entry.item.id)) continue
      // `unread` admits on the state the article had when it first appeared —
      // that is what makes the pile drain monotonically instead of churning.
      if (filter === 'unread' && entry.item.read) continue
      admittedRef.current.add(entry.item.id)
      admittedAny = true
    }
    if (admittedAny) setAdmissionTick(tick => tick + 1)
  }, [allEntries, filter])

  const entries = useMemo(
    () => allEntries.filter(entry => admittedRef.current.has(entry.item.id)),
    // admissionTick is the dependency that matters — admittedRef is a ref so
    // that admission does not re-run this memo mid-pass.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [allEntries, admissionTick],
  )

  /** Rebuilding membership is the one thing that may reorder the deck under the
   *  reader, so it happens only on an explicit change to what the deck is of. */
  const rebuildDeck = useCallback(() => {
    admittedRef.current = new Set()
    setAdmissionTick(tick => tick + 1)
    // Indices no longer point at the same articles, so the traversal restarts
    // rather than carrying a stale cursor that would mark the wrong span.
    navigatingRef.current = true
    lastIndexRef.current = 0
    lastIdRef.current = null
    setActiveIndex(0)
    scrollerRef.current?.scrollTo({ top: 0 })
  }, [])

  const changeFilter = useCallback((next: RssDeckFilterBlock) => {
    rebuildDeck()
    setFilter(next)
    try { localStorage.setItem(DECK_FILTER_KEY, next) } catch { /* optional */ }
  }, [rebuildDeck])

  const toggleSource = useCallback((feedId: string | null) => {
    setSelectedSources(current => {
      // null is the "All sources" chip — it clears rather than selecting every
      // id, so a newly added feed is included by default.
      const next = feedId === null
        ? new Set<string>()
        : new Set(current)
      if (feedId !== null) {
        if (next.has(feedId)) next.delete(feedId)
        else next.add(feedId)
      }
      try { localStorage.setItem(DECK_SOURCES_KEY, JSON.stringify([...next])) } catch { /* optional */ }
      return next
    })
    rebuildDeck()
  }, [rebuildDeck])

  // Articles the reader explicitly put back to unread — leaving such a card
  // must not immediately undo the undo.
  const keptUnreadRef = useRef(new Set<string>())
  const onMarkReadRef = useRef(onMarkRead)
  onMarkReadRef.current = onMarkRead

  /** Commit the cards just left behind. Called with everything passed in one
   *  scroll, so a fast flick over several cards is still a single write. */
  const commitReads = useCallback((items: RssFeedItemBlock[]) => {
    // Only "keep unread" excludes an article. Nothing else may veto a mark:
    // the previous guard skipped anything already carrying `dismissedAt`, which
    // meant an article whose fields disagreed could never be repaired.
    const pending = items.filter(item => !keptUnreadRef.current.has(item.id))
    if (pending.length > 0) onMarkReadRef.current(pending)
  }, [])

  // Day stacks. The deck is chronological, so a day is a contiguous run of
  // cards — the same grouping the timeline's date filter uses, over the same
  // helper, so the two surfaces can never disagree about where a day starts.
  const dayGroups = useMemo(
    () => buildRssTimelineDayGroupsBlock(entries.map(entry => entry.item.pubDate)),
    [entries],
  )
  const activeDayKey = rssItemDayKeyBlock(entries[activeIndex]?.item.pubDate ?? null) ?? '__undated__'

  /** Unread and total per day, both over the deck as it stands. The stack size
   *  is fixed; only the unread half moves, and it only ever moves down. */
  const dayCounts = useMemo(() => rssDeckDayCountsBlock(entries), [entries])
  const activeCounts = dayCounts.get(activeDayKey) ?? { unread: 0, total: 0 }


  const [datePickerOpen, setDatePickerOpen] = useState(false)
  const [visibleMonth, setVisibleMonth] = useState<{ year: number; monthIndex: number } | null>(null)
  const pendingJumpRef = useRef<number | null>(null)

  /** Day key -> where that stack starts, so a calendar cell can jump straight
   *  into the deck without the calendar knowing anything about indices. */
  const dayStartIndex = useMemo(() => {
    const map = new Map<string, number>()
    for (const group of dayGroups) map.set(group.key, group.firstIndex)
    return map
  }, [dayGroups])

  const calendarMonth = visibleMonth ?? rssMonthOfDayKeyBlock(activeDayKey)
  const calendarWeeks = useMemo(
    () => buildRssCalendarWeeksBlock(calendarMonth.year, calendarMonth.monthIndex, dayCounts),
    [calendarMonth.year, calendarMonth.monthIndex, dayCounts],
  )

  const shiftMonth = useCallback((delta: number) => {
    setVisibleMonth(current => {
      const base = current ?? rssMonthOfDayKeyBlock(activeDayKey)
      const date = new Date(base.year, base.monthIndex + delta, 1)
      return { year: date.getFullYear(), monthIndex: date.getMonth() }
    })
  }, [activeDayKey])

  const jumpToDayKey = useCallback((key: string) => {
    const index = dayStartIndex.get(key)
    if (index === undefined) return
    setDatePickerOpen(false)
    navigatingRef.current = true
    lastIndexRef.current = index
    lastIdRef.current = entriesRef.current[index]?.item.id ?? null
    setActiveIndex(index)
    pendingJumpRef.current = index
  }, [dayStartIndex])


  useEffect(() => {
    const index = pendingJumpRef.current
    if (index === null) return
    pendingJumpRef.current = null
    const scroller = scrollerRef.current
    const card = scroller?.children[index] as HTMLElement | undefined
    if (scroller && card) {
      const base = (scroller.children[0] as HTMLElement).offsetTop
      scroller.scrollTop = card.offsetTop - base
    }
    // A jump that lands where we already were fires no scroll event, which
    // would leave `navigating` armed and swallow the next real swipe's read.
    requestAnimationFrame(() => { navigatingRef.current = false })
  }, [activeIndex])

  /** The next unread article after the current card, or the first one anywhere
   *  if there is none ahead — in an "Everything" deck most cards are already
   *  read, so the reader needs a way past them that is not 40 swipes. */
  const nextUnreadIndex = useMemo(() => {
    for (let i = activeIndex + 1; i < entries.length; i++) {
      if (!entries[i].item.read) return i
    }
    for (let i = 0; i <= activeIndex && i < entries.length; i++) {
      if (!entries[i].item.read) return i
    }
    return null
  }, [entries, activeIndex])

  const skipToNextUnread = useCallback(() => {
    if (nextUnreadIndex === null) return
    // Deliberately does NOT mark the cards it passes. Skipping to unread is
    // navigation; the swipe is what constitutes reading.
    navigatingRef.current = true
    lastIndexRef.current = nextUnreadIndex
    lastIdRef.current = entriesRef.current[nextUnreadIndex]?.item.id ?? null
    setActiveIndex(nextUnreadIndex)
    pendingJumpRef.current = nextUnreadIndex
  }, [nextUnreadIndex])


  // Which card owns the viewport, and therefore what counts as read.
  //
  // This used to be an IntersectionObserver, which made the read mark
  // probabilistic in three ways: iOS drops intersection callbacks during
  // momentum snap scrolling, so a fast pass could leave cards unmarked;
  // `activeIndexRef` lags between the observer's setState and React's commit,
  // so two callbacks in one frame shared a stale starting point; and the effect
  // tore itself down and rebuilt on every index change, losing callbacks in the
  // gap. The symptom was a day's unread count that only sometimes went down.
  //
  // Geometry is exact instead. Every card is one scroller-height, so the index
  // IS `scrollTop / clientHeight` — no thresholds, no dwell, nothing to miss.
  const entriesRef = useRef(entries)
  entriesRef.current = entries
  /** The card we were last settled on, held by ID rather than by index.
   *
   *  An index is not a stable name for an article here. The deck grows while it
   *  is being read — cached backlog pages hydrate for seconds after open, and
   *  every visibilitychange refresh pulls in newer articles — and entries are
   *  ordered by date, so anything newer than the reader's position shifts it
   *  and everything after it. A numeric cursor then names a DIFFERENT article
   *  than the one it was set on, and the commit span marks the wrong cards:
   *  usually already-read ones, where nothing visibly happens, while the
   *  article actually swiped past stays unread. An id survives the reshuffle. */
  const lastIdRef = useRef<string | null>(null)
  /** Only used before the first settle has an id to hold. */
  const lastIndexRef = useRef(0)
  /** Set while a jump is in flight, so calendar and skip-to-unread move the
   *  reader without reading anything on the way. */
  const navigatingRef = useRef(false)
  const settleFrameRef = useRef<number | null>(null)

  const indexByIdRef = useRef(new Map<string, number>())
  indexByIdRef.current = useMemo(() => {
    const map = new Map<string, number>()
    entries.forEach((entry, index) => map.set(entry.item.id, index))
    return map
  }, [entries])

  /** Where the cursor's article sits in the deck AS IT IS NOW. Falls back to
   *  the raw index only before the first settle, or if that article has left
   *  the deck entirely. */
  const cursorIndex = useCallback((): number => {
    const id = lastIdRef.current
    if (id === null) return lastIndexRef.current
    const index = indexByIdRef.current.get(id)
    return index === undefined ? lastIndexRef.current : index
  }, [])

  const commitSpan = useCallback((from: number, to: number) => {
    const passed: RssFeedItemBlock[] = []
    for (let i = from; i < to; i++) {
      const entry = entriesRef.current[i]
      if (entry) passed.push(entry.item)
    }
    if (passed.length > 0) commitReads(passed)
  }, [commitReads])

  /** Which card the deck is settled on, read off the cards themselves.
   *
   *  Asks the sections where they are rather than assuming each is exactly one
   *  viewport tall. They are, in CSS — but `clientHeight` is a live measurement
   *  of the window, and iOS changes it mid-scroll when the toolbar collapses,
   *  so dividing by it made the index drift away from the card on screen. A
   *  section's laid-out top is a fact about the layout and cannot drift. */
  const settledIndex = useCallback((): number | null => {
    const scroller = scrollerRef.current
    if (!scroller || scroller.clientHeight === 0) return null
    const total = entriesRef.current.length
    if (total === 0) return null
    const cards = scroller.children
    const base = (cards[0] as HTMLElement | undefined)?.offsetTop ?? 0
    const offsets: number[] = []
    for (let i = 0; i < cards.length; i++) offsets.push((cards[i] as HTMLElement).offsetTop - base)
    return Math.min(total - 1, Math.max(0, rssSettledCardIndexBlock(offsets, scroller.scrollTop)))
  }, [])

  const settle = useCallback(() => {
    settleFrameRef.current = null
    const index = settledIndex()
    if (index === null) return

    // Window ahead on every frame so the next card is mounted before it is
    // needed — that is presentation, and being early costs nothing.
    setActiveIndex(current => (current === index ? current : index))

    // One index drives both what is shown and what is read. They used to be
    // computed differently — round() for the window, a threshold for the commit
    // — and once the deck drifted a fraction of a card the two disagreed, which
    // put the cursor a card behind the visible one and made every article take
    // two swipes to turn over.
    const step = rssTraversalStepBlock(cursorIndex(), index, navigatingRef.current)
    navigatingRef.current = false
    if (step.commitTo > step.commitFrom) commitSpan(step.commitFrom, step.commitTo)
    lastIndexRef.current = step.nextCursor
    lastIdRef.current = entriesRef.current[step.nextCursor]?.item.id ?? null
  }, [commitSpan, cursorIndex, settledIndex])

  const commitReadsRef = useRef(commitReads)
  commitReadsRef.current = commitReads

  // Leaving the deck is leaving the current card, which under a departure rule
  // is exactly the same disposition as swiping past it. Without this the last
  // article of every session would stay unread.
  useEffect(() => () => {
    const id = lastIdRef.current
    const index = id === null ? lastIndexRef.current : indexByIdRef.current.get(id) ?? lastIndexRef.current
    const entry = entriesRef.current[index]
    if (entry) commitReadsRef.current([entry.item])
  }, [])

  /** Articles arriving is not the reader moving.
   *
   *  A fetch inserts a day's new articles at the top of the deck, so every
   *  card's offset shifts and the next settle reports a position nobody
   *  scrolled to. Read as traversal, that span marks the whole delivery read
   *  the moment it lands — the reader never saw any of it.
   *
   *  So a change in the deck's COMPOSITION re-bases the cursor onto whatever is
   *  now on screen, committing nothing. Marking an article read does not change
   *  composition (same ids, same order, same length), so an ordinary read still
   *  leaves the cursor alone. Done here rather than by arming a flag for the
   *  next settle: if no scroll follows, a flag would sit armed and swallow the
   *  reader's next genuine swipe. */
  const deckSizeRef = useRef(0)
  useLayoutEffect(() => {
    if (entries.length === deckSizeRef.current) return
    deckSizeRef.current = entries.length
    const index = settledIndex()
    if (index === null) return
    lastIndexRef.current = index
    lastIdRef.current = entriesRef.current[index]?.item.id ?? null
  }, [entries, settledIndex])

  useEffect(() => {
    const scroller = scrollerNode
    if (!scroller) return
    const onScroll = () => {
      // One settle per frame: scroll fires far more often than the deck can
      // meaningfully change, and each settle may mount a card window.
      if (settleFrameRef.current === null) {
        settleFrameRef.current = requestAnimationFrame(settle)
      }
    }
    // Settle once on attach so the cursor starts on the card actually shown
    // rather than on index 0. It commits nothing — the reader has not left
    // anything yet — but it anchors the first real swipe.
    if (settleFrameRef.current === null) settleFrameRef.current = requestAnimationFrame(settle)
    scroller.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      scroller.removeEventListener('scroll', onScroll)
      if (settleFrameRef.current !== null) {
        cancelAnimationFrame(settleFrameRef.current)
        settleFrameRef.current = null
      }
    }
  }, [settle, scrollerNode])



  const handleKeepUnread = useCallback((item: RssFeedItemBlock) => {
    keptUnreadRef.current.add(item.id)
    onUnmarkRead(item)
  }, [onUnmarkRead])

  const loading = loadingFeedIds.size > 0

  // Fetch the photos the reader is about to reach. Only the centred card
  // shows its image (so a flick never decodes bitmaps nobody stops on), which
  // left each landing card downloading its photo only once you got there. A
  // detached Image downloads into the HTTP cache without decoding; holding
  // just these few keeps the requests alive and nothing more (IOS-MEMORY).
  const prefetchRef = useRef(new Map<string, HTMLImageElement>())
  useEffect(() => {
    const wanted = new Set<string>()
    for (const offset of [1, 2, -1]) {
      const url = entries[activeIndex + offset]?.item.imageUrl
      if (url) wanted.add(url)
    }
    const held = prefetchRef.current
    for (const url of held.keys()) if (!wanted.has(url)) held.delete(url)
    for (const url of wanted) {
      if (held.has(url)) continue
      const image = new Image()
      image.decoding = 'async'
      image.src = url
      held.set(url, image)
    }
  }, [entries, activeIndex])

  if (entries.length === 0) {
    if (!loading) {
      return (
        <EmptyStateBlock
          fill done
          icon={Check}
          title="Inbox clear"
          description="Nothing unread. Pull a refresh from the timeline view to fetch more."
        />
      )
    }
    return (
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-8 text-center">
        <APP_ICONS.loading className="h-5 w-5 animate-spin text-muted-foreground" />
        <p className="text-sm text-muted-foreground">Loading your feeds…</p>
      </div>
    )
  }

  const windowStart = Math.max(0, activeIndex - WINDOW_RADIUS)
  const windowEnd = Math.min(entries.length - 1, activeIndex + WINDOW_RADIUS)

  // Where a card's content starts. Full-bleed, it clears the clock and the
  // floating date bar; otherwise the bar sits above the deck.
  const deckStyle = {
    '--ltm-reels-top': fullBleed && !datePickerOpen ? 'calc(var(--ltm-safe-top, 0px) + 3.75rem)' : '1.5rem',
  } as CSSProperties
  const floatBar = fullBleed && !datePickerOpen

  return (
    <div className="relative flex min-h-0 flex-1 flex-col" style={deckStyle}>
      {/* Date bar. Always visible, because "which day am I in" is the question
          a chronological deck constantly raises and a full-screen card gives no
          other way to answer — the timeline can show day headers between cards,
          reels cannot. The count is the stack's, not the whole inbox's. */}
      <div
        className={cn(
          'shrink-0',
          // Full-bleed: over the photo, under the clock, on a scrim that fades
          // into the card. Opening the picker turns it back into a sheet.
          floatBar
            ? 'absolute inset-x-0 top-0 z-20 bg-gradient-to-b from-black/70 via-black/35 to-transparent pb-6 text-white'
            : 'border-b border-border/60 bg-background/95 backdrop-blur-xl',
          // The clock above is light for the deck; keep the open sheet dark
          // under it so it stays readable.
          fullBleed && datePickerOpen && 'dark text-foreground',
        )}
        style={fullBleed ? { paddingTop: 'var(--ltm-safe-top, 0px)' } : undefined}
      >
        <div className="flex items-center pr-2">
        <button
          type="button"
          onClick={() => setDatePickerOpen(open => !open)}
          aria-expanded={datePickerOpen}
          aria-label="Jump to a date"
          className="flex min-w-0 flex-1 items-center gap-2 px-4 py-2 text-left"
        >
          <CalendarDays className={cn('h-4 w-4 shrink-0', floatBar ? 'text-white/80' : datePickerOpen ? 'text-foreground' : 'text-muted-foreground')} />
          <span className="min-w-0 truncate text-body font-semibold">
            {rssDayDateLabelBlock(activeDayKey)}
          </span>
          {/* How far through the day: the line fills as stories are read, and
              what is left is counted beside it. It replaced a "3/18" and a
              Read badge on every card. Transform only, so it costs a
              composite, not a layout. */}
          <span
            role="progressbar"
            aria-label="Read today"
            aria-valuemin={0}
            aria-valuemax={activeCounts.total}
            aria-valuenow={activeCounts.total - activeCounts.unread}
            className={cn('relative mx-1 h-[3px] min-w-12 flex-1 overflow-hidden rounded-full', floatBar ? 'bg-white/25' : 'bg-muted')}
          >
            <span
              className={cn('absolute inset-0 origin-left rounded-full transition-transform duration-200 ease-out motion-reduce:transition-none', floatBar ? 'bg-white' : 'bg-foreground')}
              style={{ transform: `scaleX(${activeCounts.total ? (activeCounts.total - activeCounts.unread) / activeCounts.total : 0})` }}
            />
          </span>
          <span className={cn('shrink-0 text-caption tabular-nums', floatBar ? 'text-white/75' : 'text-muted-foreground')}>
            {activeCounts.unread} left
          </span>
        </button>
        {headerActions && (
          <div className={cn('flex shrink-0 items-center', !floatBar && '[&_button]:text-muted-foreground')}>
            {headerActions}
          </div>
        )}
        </div>

        {datePickerOpen && (
          <div className="flex items-center gap-1 border-t border-border/40 px-4 py-2">
            <span className="mr-1 text-caption text-muted-foreground">Stack</span>
            <WorkspaceSegmentedBlock
              ariaLabel="Stack"
              options={[{ value: 'all', label: 'Everything' }, { value: 'unread', label: 'Unread only' }]}
              value={filter}
              onChange={changeFilter}
            />
          </div>
        )}

        {datePickerOpen && (
          <div className="border-t border-border/40 px-4 py-3">
            {/* Sources. "All" clears the set rather than selecting every id, so
                a feed added later is included instead of silently missing. */}
            {sources.length > 1 && (
              <div className="mb-3 flex gap-1.5 overflow-x-auto overscroll-x-contain pb-1 touch-pan-x [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
                <button
                  type="button"
                  onClick={() => toggleSource(null)}
                  aria-pressed={selectedSources.size === 0}
                  className={cn(
                    'shrink-0 whitespace-nowrap rounded-full border px-2.5 py-1 text-label font-medium',
                    selectedSources.size === 0
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'border-border text-muted-foreground hover:bg-muted',
                  )}
                >
                  All sources
                </button>
                {sources.map(source => (
                  <button
                    key={source.id}
                    type="button"
                    onClick={() => toggleSource(source.id)}
                    aria-pressed={selectedSources.has(source.id)}
                    className={cn(
                      'shrink-0 max-w-[9rem] truncate rounded-full border px-2.5 py-1 text-label font-medium',
                      selectedSources.has(source.id)
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-border text-muted-foreground hover:bg-muted',
                    )}
                  >
                    {source.title}
                  </button>
                ))}
              </div>
            )}

            {/* Month grid. A horizontal chip row could only ever show the last
                few days; the backlog runs months deep, and a calendar is how a
                reader already thinks about "go to the 21st". */}
            <div className="mb-2 flex items-center gap-1">
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                aria-label="Previous month"
                className="ltm-touch-target rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="min-w-0 flex-1 text-center text-body font-semibold">
                {rssMonthLabelBlock(calendarMonth.year, calendarMonth.monthIndex)}
              </span>
              <button
                type="button"
                onClick={() => shiftMonth(1)}
                aria-label="Next month"
                className="ltm-touch-target rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center">
              {WEEKDAY_LABELS.map(label => (
                <div key={label} className="pb-1 text-micro font-medium text-muted-foreground/70">
                  {label}
                </div>
              ))}
              {calendarWeeks.flat().map((cell, index) => {
                if (!cell) return <div key={`pad-${index}`} />
                const hasArticles = cell.total > 0
                const isActive = cell.key === activeDayKey
                return (
                  <button
                    key={cell.key}
                    type="button"
                    disabled={!hasArticles}
                    onClick={() => jumpToDayKey(cell.key)}
                    aria-label={`${cell.day}: ${cell.unread} unread of ${cell.total}`}
                    className={cn(
                      'flex flex-col items-center rounded-lg py-1 text-body tabular-nums transition-colors',
                      // A day with nothing in it is not a destination. Dimming
                      // rather than hiding keeps the grid readable as a month.
                      !hasArticles && 'text-muted-foreground/30',
                      hasArticles && !isActive && 'hover:bg-muted',
                      isActive && 'bg-primary text-primary-foreground',
                    )}
                  >
                    <span className={cn('leading-tight', hasArticles && !isActive && 'font-semibold')}>
                      {cell.day}
                    </span>
                    {/* Unread over total, same pair as the date bar. Unread is
                        the number that moves, so it carries the emphasis. */}
                    <span className={cn(
                      'text-nano leading-tight',
                      isActive ? 'text-primary-foreground/80' : 'text-muted-foreground/70',
                    )}>
                      {hasArticles ? `${cell.unread}/${cell.total}` : '\u00A0'}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        )}
      </div>

      <div className="relative min-h-0 flex-1">
      <div
        ref={attachScroller}
        className="ltm-reels-scroller h-full overflow-y-auto overscroll-contain"
      >
        {entries.map((entry, index) => {
          const mounted = index >= windowStart && index <= windowEnd
          return (
            <section
              key={entry.item.id}
              // Dark even before its card mounts: cards far from the reader
              // are empty sections, and a fast swipe showed them as light gaps.
              className="ltm-reels-card relative flex h-full w-full flex-col bg-black"
            >
              {mounted ? (
                <RssReelCardBlock
                  item={entry.item}
                  feedTitle={entry.feedTitle}
                  alsoIn={entry.alsoIn}
                  active={index === activeIndex}
                  onOpen={() => onOpen(entry.item)}
                  onToggleSaved={() => onToggleSaved(entry.item)}
                  presetTags={presetTags}
                  tagColors={tagColors}
                  onToggleTag={(tag) => onToggleTag(entry.item, tag)}
                  onSkipToNextUnread={skipToNextUnread}
                  hasNextUnread={nextUnreadIndex !== null}
                  onKeepUnread={() => handleKeepUnread(entry.item)}
                  keptUnread={keptUnreadRef.current.has(entry.item.id)}
                />
              ) : null}
            </section>
          )
        })}
      </div>
      </div>
    </div>
  )
}
