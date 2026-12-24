import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { ChevronDown, ChevronRight, Layers, ListFilter, Plus, Rss, Sparkles, X } from 'lucide-react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { useNavigate } from 'react-router-dom'
import { PhoneLargeTitleBlock } from '@/components/lego_blocks/units/PhoneListBlock'
import { EmptyStateBlock, ErrorStateBlock, LoadingStateBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import { useUILayoutBlock } from '@/components/lego_blocks/hooks/shared/useUILayoutBlock'
import { useRouteActivityBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'
import { claimPageTopInsetBlock } from '@/services/lego_blocks/units/pageTopInsetBlock'
import { dispatchTopChromeAppearanceBlock } from '@/services/lego_blocks/units/topChromeAppearanceBlock'
import RssTimelineBlock from './RssTimelineBlock'
import RssReelsBlock from './RssReelsBlock'
import RssFeedItemRowBlock from './RssFeedItemRowBlock'
import { RssDayListBlock, RssSourceFilterBlock, type RssThemeDigestEntryBlock } from './RssDayListBlock'
import RssFeedPanelHeaderBlock from './RssFeedPanelHeaderBlock'
import RssPhoneListBlock from './RssPhoneListBlock'
import OverflowMenuButtonBlock from '@/components/lego_blocks/units/ui/OverflowMenuButtonBlock'
import type { ContextMenuEntryBlock } from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import { RssFeedSectionBlock, RssFeedTreeBlock } from './RssFeedTreeBlock'
import { RssReadingListBlock, RssReadingSourcesBlock } from './RssReadingListBlock'
import RssReadingBarBlock from './RssReadingBarBlock'
import { useRssRemovalBlock, useRssRemovalPicksBlock } from '@/components/lego_blocks/hooks/shared/useRssRemovalBlock'
import { rssItemRemovableBlock } from '@/services/lego_blocks/units/rssRemovalBlock'
import { useRssListChoicesBlock } from '@/components/lego_blocks/hooks/shared/useRssListChoicesBlock'
import { useExpandedSetBlock } from '@/components/lego_blocks/hooks/shared/useExpandedSetBlock'
import {
  forgetRssItemBlock,
  markAllRssItemsReadBlock,
  markRssItemViewedBlock,
  markRssItemsReadBlock,
  removeRssItemsBlock,
  replaceRssItemBlock,
  setRssItemsReadBlock,
  toggleRssItemSavedBlock,
  toggleRssItemTagBlock,
  unmarkRssItemReadBlock,
  useRssFeedsBlock,
} from '@/components/lego_blocks/hooks/shared/useRssFeedsBlock'
import { collapseDuplicateRssEntriesBlock, rssAlsoInLabelBlock } from '@/services/lego_blocks/units/rssDuplicateBlock'
import { buildFeedGroupTreeBlock, rssItemReadableBlock, rssReaderFeedsBlock, type RssArticleNavStateBlock, type RssFeedGroupTreeNodeBlock, type RssFeedItemBlock, type RssFeedResultBlock } from '@/services/lego_blocks/units/rssFeedBlock'
import { RSS_UNREAD_INBOX_ID_BLOCK, buildUnreadInboxItemsBlock, flattenVisibleRssRowsBlock, rssRowIdBlock, nextRssViewModeBlock, type RssViewModeBlock } from '@/services/lego_blocks/units/rssRowsBlock'
import { cn } from '@/lib/utils'
import { rssChosenSourcesBlock, rssColumnSourcesBlock } from '@/services/lego_blocks/units/rssSourceColumnBlock'
import { identityMemoBlock } from '@/services/lego_blocks/units/identityMemoBlock'
import { localDayBlock, regroupRssDayInboxByThemeBlock } from '@/services/lego_blocks/units/rssTopicBlock'
import { loadRssTopicsOrch, readRssTopicsOrch, subscribeRssTopicsOrch } from '@/services/orchestrators/rssTopicOrch'
import { buildRssDayInboxBlock, type RssDayInboxBlock } from '@/services/lego_blocks/units/rssStoryBlock'
import { ChipBlock } from '@/components/lego_blocks/units/ui/ChipBlock'

interface RssFeedPanelBlockProps {
  /** 'native': F9's look on a phone: a quiet header, plain counts, the list by day. 'reading': the same on the desktop, with
   *  the column of sources, a two-row bar and quieter rows (RssReadingListBlock). */
  appearance?: 'default' | 'native' | 'reading'
  onOpenArticle: (
    item: RssFeedItemBlock,
    onItemUpdate: (updated: RssFeedItemBlock) => void,
    onItemRemove: () => void,
    presetTags: string[],
    tagColors: Record<string, string>,
  ) => void
  onClose: () => void
  /** Emits whenever the open article or the surrounding queue changes; null
   *  when no article is open. */
  onNavStateChange?: (nav: RssArticleNavStateBlock | null) => void
  /** True while the reader is showing an article. The panel then stops claiming
   *  ↑/↓, because in that mode those keys scroll the article body — only the
   *  owner of the reader knows when it closed, so this can't be derived here. */
  articleOpen?: boolean
  className?: string
  /** Native: only the articles that arrived on this day (YYYY-MM-DD, local). */
  day?: string | null
  /**
   * Native: an article opened from elsewhere (the Overview's topics). The list
   * groups by theme, opens its day and its group, marks it, and scrolls to it.
   * A new `nonce` asks again for the same article.
   */
  focus?: { itemId: string; nonce: number } | null
  /**
   * Native, by theme: a theme's digest from the other sources opens beside the
   * list like an article (the caller draws it). Without this the digest shows
   * as a box under the theme's articles.
   */
  onOpenDigest?: (entry: RssThemeDigestEntryBlock) => void
  /** The digest open beside the list, to mark its row */
  activeDigestKey?: string | null
  /** The iPhone's list (RssPhoneListBlock): the page's large title, what the bar
   *  shows once it folds, the line under it, and entries of its own for the
   *  filter menu. Given, the panel draws the whole phone screen, title included. */
  phoneTitle?: { title: ReactNode; compactTitle?: ReactNode; below?: ReactNode; menuEntries?: ContextMenuEntryBlock[] }
}

export default function RssFeedPanelBlock({
  onOpenArticle,
  onClose,
  onNavStateChange,
  articleOpen,
  className,
  appearance = 'default',
  day = null,
  focus = null,
  onOpenDigest,
  activeDigestKey = null,
  phoneTitle,
}: RssFeedPanelBlockProps) {
  const native = appearance !== 'default'
  const reading = appearance === 'reading'
  const { layout } = useUILayoutBlock()
  const navigate = useNavigate()
  // This is intentionally device-local: iPhone gets the spacious timeline by
  // default without changing a desktop user's compact explorer preference.
  // The iPhone keeps its own: its list is the dense one (List), the iPad's the timeline
  const phone = native && !reading && layout.mode === 'phone' && phoneTitle !== undefined
  const viewKey = phone ? 'ltm-rss-phone-view' : 'ltm-rss-view-mode'
  const [viewMode, setViewMode] = useState<RssViewModeBlock>(() => {
    try {
      const saved = localStorage.getItem(viewKey)
      if (saved === 'compact' || saved === 'timeline' || saved === 'reels') return saved
    } catch { /* storage is optional */ }
    return layout.surface === 'capacitor-ios' && !phone ? 'timeline' : 'compact'
  })
  // Reels is a full-viewport deck, so it only makes sense where the viewport is
  // the whole screen. On desktop the toggle skips it rather than offering a
  // mode that would render one article inside a sidebar.
  const reelsAvailable = layout.surface === 'capacitor-ios'
  const routeActive = useRouteActivityBlock()
  // Feed data, read state and every article mutation live in one module-level
  // store shared by every RSS surface — see useRssFeedsBlock.
  const {
    feeds: allFeeds, preferences, loading, refreshing, loadingFeedIds, sessionReadIds,
    hasFeedsConfigured, configError, refresh,
  } = useRssFeedsBlock()
  const {
    readableTab, chooseReadableTab, unreadOnly: unreadChosen, toggleUnreadOnly, sourceFilter, chooseSourceFilter, groupBy, toggleGroupBy, setGroupBy,
  } = useRssListChoicesBlock()
  const [focusedFeedId, setFocusedFeedId] = useState<string | null>(null)
  // "Remove read articles" works on the list as it is narrowed now, and shows each one it
  // would take: Unread is off while it runs, and a timeline gives way to the list.
  const [viewBefore, setViewBefore] = useState<RssViewModeBlock | null>(null)
  const endRemoval = useCallback(() => {
    setViewBefore(null)
    if (viewBefore) setViewMode(viewBefore)
  }, [viewBefore])
  const removal = useRssRemovalBlock([day, native && readableTab, focusedFeedId, native && sourceFilter.join(',')].join('|'), endRemoval)
  const deleteMode = removal.active
  const unreadOnly = unreadChosen && !deleteMode
  const feeds = useMemo(() => {
    if (!native) return allFeeds
    const narrowed = allFeeds.map(feed => ({
      ...feed,
      items: feed.items.filter(item => rssItemReadableBlock(item) === (readableTab === 'readable')
        && (!unreadOnly || !item.read || sessionReadIds.has(item.id))
        && (!day || (Boolean(item.pubDate) && localDayBlock(new Date(item.pubDate as string)) === day))),
    }))
    return unreadOnly || day ? narrowed.filter(feed => feed.items.length > 0) : narrowed
  }, [allFeeds, native, readableTab, unreadOnly, sessionReadIds, day])
  // Feeds/groups are collapsed by default; only those explicitly expanded are in these sets.
  // Persisted in localStorage so the state survives navigation.
  const { expanded: expandedFeedIds, toggle: toggleFeedExpanded, setAll: setExpandedFeeds } = useExpandedSetBlock('ltm-rss-expanded-feeds')
  const { expanded: expandedGroupIds, toggle: toggleGroupExpanded, setAll: setExpandedGroups } = useExpandedSetBlock('ltm-rss-expanded-groups')
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null)
  // Row buttons keyed by rowId, so arrow keys can move DOM focus between them.
  const itemButtonRefs = useRef(new Map<string, HTMLButtonElement>())
  // Row of the article currently open in the reader — anchors its next/prev.
  const [activeRowId, setActiveRowId] = useState<string | null>(null)

  // Memoised so `handleItemClick` keeps a stable identity — it is passed to
  // every article row, and a fresh `[]` each render re-rendered the whole list.
  const presetTags = useMemo(() => preferences?.presetTags ?? [], [preferences])
  const tagColors = useMemo(() => preferences?.tagColors ?? {}, [preferences])

  const groupTree = useMemo<RssFeedGroupTreeNodeBlock[]>(() => {
    if (!preferences) return []
    return buildFeedGroupTreeBlock(preferences.groups, preferences.feeds)
  }, [preferences])

  const toggleGroupCollapsed = useCallback((groupId: string) => {
    toggleGroupExpanded(groupId)
  }, [toggleGroupExpanded])

  // The other copies of each story shown in the day inbox, by the lead's id:
  // reading the lead marks them read too, so the story does not come back.
  const storyOthersRef = useRef(new Map<string, RssFeedItemBlock[]>())
  const replaceWithStoryBlock = useCallback((updated: RssFeedItemBlock) => {
    replaceRssItemBlock(updated)
    const others = storyOthersRef.current.get(updated.id)
    if (updated.read && others?.some(other => !other.read)) setRssItemsReadBlock(others.filter(other => !other.read), true)
  }, [])

  const togglePickRef = useRef<(itemId: string) => void>(() => {})
  const handleItemClick = useCallback((item: RssFeedItemBlock, rowId: string) => {
    if (deleteMode) {
      togglePickRef.current(item.id)
      return
    }
    setSelectedItemId(item.id)
    setActiveRowId(rowId)
    if (!item.link) return
    // Opening deliberately does NOT mark read — arrow keys open articles as you
    // move, so "opened" no longer means "read". The reader reports actual
    // engagement (scrolling or dwelling) back through onItemUpdate below.
    onOpenArticle(
      item,
      replaceWithStoryBlock,
      () => {
        forgetRssItemBlock(item.id)
        setSelectedItemId(null)
        setActiveRowId(null)
      },
      presetTags,
      tagColors,
    )
  }, [deleteMode, onOpenArticle, presetTags, tagColors, replaceWithStoryBlock])

  const setTimelineViewMode = useCallback((next: RssViewModeBlock) => {
    setViewMode(next)
    try { localStorage.setItem(viewKey, next) } catch { /* optional */ }
  }, [viewKey])

  // Cycles compact -> timeline -> reels -> compact, so one button reaches every
  // mode on a phone where there is no room for a segmented control.
  const cycleViewMode = useCallback(() => {
    setTimelineViewMode(nextRssViewModeBlock(viewMode, reelsAvailable))
  }, [viewMode, reelsAvailable, setTimelineViewMode])

  useEffect(() => {
    if (viewMode === 'reels' && !reelsAvailable) setViewMode('timeline')
  }, [viewMode, reelsAvailable])

  const toggleCollapsed = useCallback((feedId: string) => {
    toggleFeedExpanded(feedId)
  }, [toggleFeedExpanded])

  const visibleFeeds = useMemo(() => {
    if (!focusedFeedId) return feeds
    return feeds.filter(f => f.feedId === focusedFeedId)
  }, [feeds, focusedFeedId])

  // Feeds in groups marked excludeFromAllUnread stay in their own group but
  // are left out of every merged view (inbox, timeline, reels) and the header
  // count.
  // Other is where the teasers go that "Only readable" keeps out of the main list
  const inboxFeeds = useMemo(
    () => rssReaderFeedsBlock(feeds, preferences, { keepTeasers: native && readableTab === 'other' }),
    [feeds, preferences, native, readableTab],
  )

  // Native: the list is an inbox by day across every source (the merged-view
  // rules apply), sources inside each day, one row per story. Days fold;
  // folded days are remembered on this device.
  const dayMode = native && !focusedFeedId
  // Desktop: every source of the day, read to the end or not, so none moves while reading.
  // One chosen there keeps the list to itself, also when nothing in it is unread.
  const columnSources = useMemo(
    () => (reading ? rssColumnSourcesBlock(allFeeds, preferences, { readable: readableTab === 'readable', day }) : []),
    [reading, allFeeds, preferences, readableTab, day],
  )
  const chosenSources = useMemo(() => rssChosenSourcesBlock(sourceFilter, columnSources), [sourceFilter, columnSources])
  const filteredInboxFeeds = useMemo(() => {
    const chosen = new Set(sourceFilter)
    if (chosenSources.length > 0) return inboxFeeds.filter(feed => chosen.has(feed.feedId))
    return chosen.size > 0 && inboxFeeds.some(feed => chosen.has(feed.feedId)) ? inboxFeeds.filter(feed => chosen.has(feed.feedId)) : inboxFeeds
  }, [inboxFeeds, sourceFilter, chosenSources])
  // All that may go: what this list holds, nothing it is narrowed away from
  const listed = useMemo(() => (deleteMode ? (dayMode ? filteredInboxFeeds : visibleFeeds).flatMap(feed => feed.items) : []), [deleteMode, dayMode, filteredInboxFeeds, visibleFeeds])
  const { picks: pendingDeleteIds, toggle: togglePick } = useRssRemovalPicksBlock(removal, listed)
  togglePickRef.current = togglePick
  const startRemoval = () => {
    if (!dayMode && !visibleFeeds.some(feed => feed.items.some(rssItemRemovableBlock))) return
    if (viewMode === 'timeline') { setViewBefore(viewMode); setViewMode('compact') }
    removal.start()
  }
  const confirmRemoval = () => {
    removeRssItemsBlock([...pendingDeleteIds])
    removal.end()
  }
  // Grouping every day's stories is the costly step; deferred so a backlog
  // still streaming in never holds up scrolling or the keyboard.
  const deferredInboxFeeds = useDeferredValue(filteredInboxFeeds)
  // Remembered across visits, keyed on the store snapshot and the filters that
  // shape it, so returning to the list does not regroup every story
  const sourceInbox = useMemo<RssDayInboxBlock[]>(
    () => (dayMode
      // The day is a key too: without it, picking another day kept the last day's list
      ? identityMemoBlock('rss-day-inbox', [allFeeds, preferences, readableTab, unreadOnly, sessionReadIds, sourceFilter.join(','), day ?? '', deferredInboxFeeds === filteredInboxFeeds], () =>
        buildRssDayInboxBlock({ feeds: deferredInboxFeeds, configs: preferences?.feeds ?? [], unreadOnly, sessionReadIds }))
      : []),
    [dayMode, deferredInboxFeeds, filteredInboxFeeds, allFeeds, preferences, readableTab, unreadOnly, sessionReadIds, sourceFilter, day],
  )
  const byTheme = dayMode && groupBy === 'themes'
  // The days' topics, read from the vault once each; a sorting pass redraws the list
  const [topicsTick, setTopicsTick] = useState(0)
  useEffect(() => (byTheme ? subscribeRssTopicsOrch(() => setTopicsTick(t => t + 1)) : undefined), [byTheme])
  const inboxDaysKey = sourceInbox.map(d => d.day).join(',')
  useEffect(() => {
    if (!byTheme) return
    for (const d of inboxDaysKey.split(',')) if (/^\d{4}-\d{2}-\d{2}$/.test(d)) loadRssTopicsOrch(d).catch(() => undefined) // asked again when the day is next shown
  }, [byTheme, inboxDaysKey])
  const dayInbox = useMemo<RssDayInboxBlock[]>(
    // Narrowed to chosen sources: only theirs, without what the other sources had
    () => (byTheme ? regroupRssDayInboxByThemeBlock(sourceInbox, d => readRssTopicsOrch(d), { outside: filteredInboxFeeds === inboxFeeds }) : sourceInbox),
    [byTheme, sourceInbox, topicsTick, filteredInboxFeeds, inboxFeeds],  // eslint-disable-line react-hooks/exhaustive-deps
  )
  // Each day's whole count, whatever Unread hides: the filter chooses the rows,
  // not the day's size. Grouped once per feed snapshot (only with Unread on).
  const totalsFilter = (reading ? chosenSources : sourceFilter).join(',')
  const dayTotals = useMemo(() => {
    if (!dayMode || !unreadOnly) return null
    return identityMemoBlock('rss-day-totals', [allFeeds, preferences, readableTab, totalsFilter], () => {
      const tabFeeds = allFeeds.map(feed => ({ ...feed, items: feed.items.filter(item => rssItemReadableBlock(item) === (readableTab === 'readable')) }))
      let base = rssReaderFeedsBlock(tabFeeds, preferences, { keepTeasers: readableTab === 'other' })
      const chosen = new Set(totalsFilter ? totalsFilter.split(',') : [])
      if (chosen.size > 0 && base.some(feed => chosen.has(feed.feedId))) base = base.filter(feed => chosen.has(feed.feedId))
      return new Map(buildRssDayInboxBlock({ feeds: base, configs: preferences?.feeds ?? [] }).map(day => [day.day, { stories: day.storyCount, unread: day.unreadCount }]))
    })
  }, [dayMode, unreadOnly, allFeeds, preferences, readableTab, totalsFilter])
  const { expanded: foldedSources, toggle: toggleSourceFolded, setAll: setFoldedSources } = useExpandedSetBlock('ltm-rss-folded-sources')
  useEffect(() => {
    const map = new Map<string, RssFeedItemBlock[]>()
    for (const day of dayInbox) for (const source of day.sources) for (const story of source.stories) {
      if (story.others.length > 0) map.set(story.lead.item.id, story.others.map(other => other.item))
    }
    storyOthersRef.current = map
  }, [dayInbox])
  const { expanded: foldedDays, toggle: toggleDayFolded, setAll: setFoldedDays } = useExpandedSetBlock('ltm-rss-folded-days')

  // Counted per article, not per copy, so the number agrees with the inbox.
  const totalUnread = useMemo(
    () => collapseDuplicateRssEntriesBlock(
      inboxFeeds.flatMap(f => f.items.map(item => ({ item, feedTitle: f.feedTitle }))),
    ).filter(entry => !entry.item.read).length,
    [inboxFeeds],
  )

  // ---------------------------------------------------------------------
  // Merged "All Unread" inbox
  // ---------------------------------------------------------------------

  const unreadInboxEntries = useMemo(
    () => buildUnreadInboxItemsBlock(inboxFeeds, sessionReadIds),
    [inboxFeeds, sessionReadIds],
  )
  const unreadInboxExpanded = expandedFeedIds.has(RSS_UNREAD_INBOX_ID_BLOCK)
  // The inbox merges every source, so it only makes sense in the all-feeds view.
  const showUnreadInbox = !focusedFeedId && !deleteMode && unreadInboxEntries.length > 0

  // ---------------------------------------------------------------------
  // Row navigation — arrow keys in the panel, next/prev in the reader
  // ---------------------------------------------------------------------

  // Mirrors the two rendering branches below: grouped tree vs. flat/focused list.
  const useGroupedRendering = Boolean(preferences && preferences.groups.length > 0 && !focusedFeedId)

  // One button opens every folder and source, or closes them all
  const groupKeys = dayInbox.flatMap(d => d.sources.map(source => `${d.day}|${source.feedId}`))
  const anythingExpanded = dayMode
    ? dayInbox.some(d => !foldedDays.has(d.day) && d.sources.some(source => !foldedSources.has(`${d.day}|${source.feedId}`)))
    : expandedFeedIds.size > 0 || expandedGroupIds.size > 0
  const toggleExpandAll = () => {
    if (dayMode) {
      // The folded days and groups of other days stay as they are
      const here = new Set([...groupKeys, ...dayInbox.map(d => d.day)])
      const elsewhere = [...foldedSources].filter(key => !here.has(key))
      setFoldedSources(anythingExpanded ? [...elsewhere, ...groupKeys] : elsewhere)
      if (!anythingExpanded) setFoldedDays([...foldedDays].filter(d => !here.has(d)))
    } else if (anythingExpanded) {
      setExpandedFeeds([])
      setExpandedGroups([])
    } else {
      setExpandedFeeds(feeds.map(feed => feed.feedId))
      setExpandedGroups((preferences?.groups ?? []).map(group => group.id))
    }
  }

  const visibleRows = useMemo(() => (dayMode
    ? dayInbox.filter(day => !foldedDays.has(day.day)).flatMap(day => day.sources.filter(source => !foldedSources.has(`${day.day}|${source.feedId}`)).flatMap(source => source.stories.map(story => ({
      rowId: rssRowIdBlock(`day:${day.day}`, story.lead.item.id),
      itemId: story.lead.item.id,
      group: `${day.day}|${source.feedId}`,
    }))))
    : flattenVisibleRssRowsBlock({
    // Native lists filter by Unread instead of offering the merged row
    unreadInbox: showUnreadInbox && !native
      ? { expanded: unreadInboxExpanded, itemIds: unreadInboxEntries.map(entry => entry.item.id) }
      : null,
    tree: useGroupedRendering ? groupTree : null,
    feeds: useGroupedRendering ? feeds : visibleFeeds,
    expandedFeedIds,
    expandedGroupIds,
  })), [
    native, showUnreadInbox, unreadInboxExpanded, unreadInboxEntries,
    useGroupedRendering, groupTree, feeds, visibleFeeds, expandedFeedIds, expandedGroupIds,
    dayMode, dayInbox, foldedDays, foldedSources,
  ])

  // An article opened from the Overview: by theme, its day and group open, marked and in view
  const pendingFocusRef = useRef<{ itemId: string; nonce: number } | null>(null)
  useEffect(() => {
    if (!focus || !dayMode) return
    pendingFocusRef.current = focus
    if (groupBy !== 'themes') setGroupBy('themes')
  }, [focus?.nonce, dayMode]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const pending = pendingFocusRef.current
    if (!pending || !byTheme) return
    for (const d of dayInbox) {
      for (const source of d.sources) {
        const story = source.stories.find(st => [st.lead, ...st.others].some(m => m.item.id === pending.itemId))
        if (!story) continue
        pendingFocusRef.current = null
        if (foldedDays.has(d.day)) toggleDayFolded(d.day)
        const key = `${d.day}|${source.feedId}`
        if (foldedSources.has(key)) toggleSourceFolded(key)
        const rowId = rssRowIdBlock(`day:${d.day}`, story.lead.item.id)
        setSelectedItemId(story.lead.item.id)
        setActiveRowId(rowId)
        // After the unfolded rows are drawn
        requestAnimationFrame(() => requestAnimationFrame(() => itemButtonRefs.current.get(rowId)?.scrollIntoView({ block: 'center' })))
        return
      }
    }
  }, [dayInbox, byTheme, foldedDays, foldedSources, toggleDayFolded, toggleSourceFolded])

  const registerItemButton = useCallback((rowId: string, node: HTMLButtonElement | null) => {
    if (node) itemButtonRefs.current.set(rowId, node)
    else itemButtonRefs.current.delete(rowId)
  }, [])

  const itemsById = useMemo(() => {
    const map = new Map<string, RssFeedItemBlock>()
    for (const feed of feeds) for (const item of feed.items) map.set(item.id, item)
    return map
  }, [feeds])

  /** Step `delta` rows from `fromRowId`. Always moves focus + the selection
   *  cursor; only opens the article when asked, so panel arrow keys stay a
   *  browse gesture while the reader's next/prev actually swaps the article. */
  const stepToRow = useCallback((fromRowId: string, delta: number, openArticle: boolean) => {
    const currentIndex = visibleRows.findIndex(row => row.rowId === fromRowId)
    if (currentIndex === -1) return false
    const target = visibleRows[currentIndex + delta]
    if (!target) return false
    // Keep the selected row mid-list while stepping with the keyboard, so the
    // next rows are always in view (focus alone scrolls it to the bottom edge)
    const button = itemButtonRefs.current.get(target.rowId)
    button?.focus({ preventScroll: true })
    button?.scrollIntoView({ block: 'center' })
    setSelectedItemId(target.itemId)
    if (openArticle) {
      const item = itemsById.get(target.itemId)
      if (item) handleItemClick(item, target.rowId)
    }
    return true
  }, [visibleRows, itemsById, handleItemClick])

  /** Two keyboard modes, both driven from the focused row button (focus stays on
   *  it even while the reader is open, so the keys keep landing here):
   *
   *  - Nothing open: ↑/↓ move to the next row AND open it, so a reading session
   *    starts on the first keypress. That immediately puts us in the other mode.
   *  - Article open: ←/→ step through articles; ↑/↓ are let through to the
   *    reader's window listener, which scrolls the article body instead.
   *
   *  Enter/Space still open via the button's native click handling, but they are
   *  no longer required for anything. */
  // From a "From other sources" row (it sits after its group's stories): ↓ opens
  // the first story after the group, ↑ its last one, so reading carries on
  const handleDigestKeyDown = useCallback((groupKey: string, event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    const rows = visibleRows as Array<{ rowId: string; itemId: string; group?: string }>
    let last = -1
    rows.forEach((row, i) => { if (row.group === groupKey) last = i })
    const firstAfter = last >= 0 ? last + 1 : rows.findIndex(row => (row.group ?? '') > groupKey)
    const target = rows[event.key === 'ArrowDown' ? firstAfter : (last >= 0 ? last : firstAfter - 1)]
    if (!target) return
    event.preventDefault()
    const button = itemButtonRefs.current.get(target.rowId)
    button?.focus({ preventScroll: true })
    button?.scrollIntoView({ block: 'center' })
    setSelectedItemId(target.itemId)
    const item = itemsById.get(target.itemId)
    if (item) handleItemClick(item, target.rowId)
  }, [visibleRows, itemsById, handleItemClick])

  const handleItemKeyDown = useCallback((rowId: string, event: KeyboardEvent<HTMLButtonElement>) => {
    if (deleteMode) return
    if (articleOpen) {
      // ←/→ are handled by the reader (it owns nav); ↑/↓ scroll the article.
      // Either way the panel must not also move the row selection.
      return
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    // Only swallow the scroll once we know there is a row to move to, so the
    // first/last row still scrolls the list normally.
    if (stepToRow(rowId, event.key === 'ArrowDown' ? 1 : -1, true)) event.preventDefault()
  }, [deleteMode, articleOpen, stepToRow])

  // Publish next/prev for the open article upward, so the reader can drive the
  // same queue without the user bouncing back to the list.
  const activeIndex = activeRowId ? visibleRows.findIndex(row => row.rowId === activeRowId) : -1
  useEffect(() => {
    if (!onNavStateChange) return
    if (activeIndex === -1) {
      onNavStateChange(null)
      return
    }
    const currentRowId = visibleRows[activeIndex].rowId
    onNavStateChange({
      position: activeIndex + 1,
      total: visibleRows.length,
      hasPrev: activeIndex > 0,
      hasNext: activeIndex < visibleRows.length - 1,
      goPrev: () => { stepToRow(currentRowId, -1, true) },
      goNext: () => { stepToRow(currentRowId, 1, true) },
    })
  }, [onNavStateChange, activeIndex, visibleRows, stepToRow])

  // On the iPhone the deck is the whole screen, clock included: the panel's
  // own bar and the shell's reserved strip under the status bar read as a
  // white band above the photos. The deck floats the bar's controls instead.
  const reelsFullBleed = viewMode === 'reels' && reelsAvailable && layout.mode === 'phone'
  const reelsOnScreen = reelsFullBleed && routeActive && !articleOpen
  useEffect(() => {
    // TEMP: why the deck drops out of full-screen ("half white frames").
    console.info(`[reels] full-screen ${reelsOnScreen ? 'on' : 'off'} · view=${viewMode} mode=${layout.mode} route=${routeActive} article=${Boolean(articleOpen)}`)
  }, [reelsOnScreen, viewMode, layout.mode, routeActive, articleOpen])
  useEffect(() => {
    if (!reelsOnScreen) return
    const releaseInset = claimPageTopInsetBlock('flush')
    dispatchTopChromeAppearanceBlock({ dark: true })
    return () => {
      releaseInset()
      dispatchTopChromeAppearanceBlock({ dark: false })
    }
  }, [reelsOnScreen])

  if (loading) {
    return (
      <div className={cn('h-full', className)}><LoadingStateBlock shape="pane" label="Reading your feeds" /></div>
    )
  }

  if (!hasFeedsConfigured && feeds.length === 0) {
    return (
      <div className={cn('flex h-full flex-col', phone && 'bg-background', className)}>
        {phone && phoneTitle && <PhoneLargeTitleBlock title={phoneTitle.title} />}
        {configError
          ? <ErrorStateBlock fill title="Your feeds could not be read" description={configError} onRetry={() => { void refresh() }} />
          : <EmptyStateBlock fill icon={Rss} title="No feeds yet" description="Follow a site or a blog and its new articles show up here." action={{ label: 'Add a feed', icon: Plus, onClick: () => navigate('/settings?tab=rss') }} />}
      </div>
    )
  }

  const reelsHeaderActions = (
    <>
      <button
        type="button"
        onClick={cycleViewMode}
        className="ltm-touch-target shrink-0 rounded-full p-2 text-white/85 hover:bg-white/10 hover:text-white"
        title="Use compact feed view"
      >
        <Layers className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={refresh}
        disabled={refreshing}
        className="ltm-touch-target shrink-0 rounded-full p-2 text-white/85 hover:bg-white/10 hover:text-white disabled:opacity-40"
        title="Refresh feeds"
      >
        <APP_ICONS.refresh className={cn('h-4 w-4', refreshing && 'animate-spin')} />
      </button>
      <button
        type="button"
        onClick={onClose}
        className="ltm-touch-target shrink-0 rounded-full p-2 text-white/85 hover:bg-white/10 hover:text-white"
        title="Close the feed"
      >
        <X className="h-4 w-4" />
      </button>
    </>
  )

  const timeline = (timelineFeeds: RssFeedResultBlock[]) => (
    <RssTimelineBlock
      feeds={timelineFeeds}
      loadingFeedIds={loadingFeedIds}
      refreshing={refreshing}
      onRefresh={refresh}
      onOpen={(item) => handleItemClick(item, rssRowIdBlock('__timeline__', item.id))}
      onViewed={markRssItemViewedBlock}
      onMarkRead={markRssItemsReadBlock}
      onUnmarkRead={unmarkRssItemReadBlock}
      onToggleSaved={toggleRssItemSavedBlock}
    />
  )

  if (reading) {
    const failed = chosenSources.length === 1 ? columnSources.find(source => source.feedId === chosenSources[0] && source.error) : undefined
    const empty = failed ? `${failed.name} is not loading: ${failed.error}`
      : loadingFeedIds.size > 0 ? 'Fetching the stories…'
        : unreadOnly ? 'Nothing unread here. Turn Unread off to see what you have read.' : 'No stories here.'
    return (
      <div className={cn('grid h-full min-h-0 grid-cols-[minmax(160px,196px)_minmax(320px,1fr)] [@container(max-width:700px)]:grid-cols-[minmax(0,1fr)]', className)}>
        <RssReadingSourcesBlock sources={columnSources} chosen={chosenSources} onChange={chooseSourceFilter} />
        <section aria-label="Stories" className="flex min-h-0 min-w-0 flex-col">
          <RssReadingBarBlock
            readableTab={readableTab}
            onChooseReadableTab={chooseReadableTab}
            unreadOnly={unreadOnly}
            onToggleUnreadOnly={toggleUnreadOnly}
            byTheme={viewMode === 'compact' ? byTheme : null}
            onToggleByTheme={toggleGroupBy}
            sourcePicker={<RssSourceFilterBlock chip options={columnSources.map(source => ({ feedId: source.feedId, title: source.name }))} chosen={chosenSources} onChange={chooseSourceFilter} />}
            anythingOpen={anythingExpanded}
            onToggleAll={viewMode === 'compact' ? toggleExpandAll : undefined}
            viewMode={viewMode}
            onToggleViewMode={cycleViewMode}
            onMarkAllRead={() => markAllRssItemsReadBlock()}
            onStartRemoval={startRemoval}
            refreshing={refreshing}
            onRefresh={refresh}
            removal={deleteMode ? { picked: pendingDeleteIds.size, any: listed.some(rssItemRemovableBlock), onConfirm: confirmRemoval, onCancel: removal.end } : null}
          />
          {viewMode === 'timeline' ? timeline(filteredInboxFeeds) : (
            <RssReadingListBlock
              days={dayInbox}
              dayTotals={dayTotals}
              byTheme={byTheme}
              empty={empty}
              foldedDays={foldedDays}
              toggleDayFolded={toggleDayFolded}
              foldedSources={foldedSources}
              toggleSourceFolded={toggleSourceFolded}
              onSourceFilter={chosenSources.length === 1 ? undefined : chooseSourceFilter}
              selectedItemId={activeDigestKey ? null : selectedItemId}
              pendingDeleteIds={deleteMode ? pendingDeleteIds : null}
              handleItemClick={handleItemClick}
              onItemKeyDown={handleItemKeyDown}
              registerItemButton={registerItemButton}
              tagColors={tagColors}
              onOpenDigest={onOpenDigest}
              onDigestKeyDown={handleDigestKeyDown}
              activeDigestKey={activeDigestKey}
              scrollKey={`${day}|${readableTab}|${chosenSources.join(',')}`}
            />
          )}
        </section>
      </div>
    )
  }

  // The iPhone: everything the bar's rows held, named, in one menu
  const phoneFilterEntries: ContextMenuEntryBlock[] = !phone ? [] : [
    { key: 'readable', label: 'Readable', checked: readableTab === 'readable', onClick: () => chooseReadableTab('readable') },
    { key: 'other', label: 'Other', checked: readableTab === 'other', onClick: () => chooseReadableTab('other') },
    { key: 's1', kind: 'separator' },
    { key: 'unread', label: 'Unread only', checked: unreadChosen, onClick: toggleUnreadOnly },
    ...(viewMode === 'compact' ? [{ key: 'theme', label: 'Group by theme', checked: groupBy === 'themes', onClick: toggleGroupBy }] : []),
    { key: 's2', kind: 'separator' },
    { key: 'list', label: 'List', checked: viewMode === 'compact', onClick: () => setTimelineViewMode('compact') },
    { key: 'cards', label: 'Cards', checked: viewMode === 'timeline', onClick: () => setTimelineViewMode('timeline') },
    ...(reelsAvailable ? [{ key: 'reels', label: 'Reels', checked: viewMode === 'reels', onClick: () => setTimelineViewMode('reels') }] : []),
    { key: 's3', kind: 'separator' },
    // The list refreshes by a pull; the cards and reels have no top to pull
    ...(viewMode !== 'compact' ? [{ key: 'refresh', label: refreshing ? 'Refreshing…' : 'Refresh', disabled: refreshing, onClick: refresh }] : []),
    { key: 'all-read', label: 'Mark all read', onClick: () => markAllRssItemsReadBlock(focusedFeedId ?? undefined) },
    { key: 'remove', label: 'Remove read articles', destructive: true, onClick: startRemoval },
    ...(phoneTitle?.menuEntries?.length ? [{ key: 's4', kind: 'separator' as const }, ...phoneTitle.menuEntries] : []),
  ]
  const phoneFilterOn = readableTab === 'other' || unreadChosen || groupBy === 'themes'
  if (phone && phoneTitle && dayMode && viewMode === 'compact') {
    return (
      <div className={cn('h-full min-h-0', className)}>
        <RssPhoneListBlock
          days={dayInbox}
          byTheme={byTheme}
          title={phoneTitle.title}
          compactTitle={phoneTitle.compactTitle}
          below={phoneTitle.below}
          chips={inboxFeeds.filter(feed => feed.items.length > 0).map(feed => ({ feedId: feed.feedId, title: feed.feedTitle.replace(/\s*\(.*\)$/, ''), unread: feed.items.filter(item => !item.read).length }))}
          chosen={sourceFilter}
          onChoose={chooseSourceFilter}
          filterEntries={phoneFilterEntries}
          filterOn={phoneFilterOn}
          onOpen={handleItemClick}
          presetTags={presetTags}
          onRefresh={refresh}
          refreshing={refreshing} loading={loadingFeedIds.size > 0}
          removal={deleteMode ? { picks: pendingDeleteIds, onToggle: (item) => togglePick(item.id), onConfirm: confirmRemoval, onCancel: removal.end } : null}
          onOpenDigest={onOpenDigest}
        />
      </div>
    )
  }

  return (
    <div className={cn('flex h-full flex-col', className)}>
      {phone && phoneTitle && !reelsFullBleed && (
        <div className="flex h-11 shrink-0 items-center gap-2 border-b-[0.5px] border-border/60 px-4">
          <span className="min-w-0 flex-1 truncate text-section font-semibold">{phoneTitle.compactTitle ?? phoneTitle.title}</span>
          <OverflowMenuButtonBlock entries={phoneFilterEntries} title="Filter and view" icon={ListFilter} on={phoneFilterOn} className="ltm-touch-target rounded-full !p-1.5 !text-link [&_svg]:h-5 [&_svg]:w-5" />
        </div>
      )}
      {!reelsFullBleed && !phone && <RssFeedPanelHeaderBlock
        native={native}
        title={focusedFeedId ? (feeds.find(f => f.feedId === focusedFeedId)?.feedTitle ?? 'Feed') : 'RSS Feeds'}
        onClose={onClose}
        onRefresh={refresh}
        refreshing={refreshing}
        totalUnread={viewMode === 'reels' ? undefined : totalUnread}
        onMarkAllRead={viewMode === 'reels' ? undefined : () => markAllRssItemsReadBlock(focusedFeedId ?? undefined)}
        deleteMode={deleteMode}
        pendingDeleteCount={pendingDeleteIds.size}
        onEnterDeleteMode={viewMode === 'reels' ? undefined : startRemoval}
        onConfirmDelete={confirmRemoval}
        onCancelDeleteMode={removal.end}
        focusedFeedId={focusedFeedId}
        onClearFocus={() => setFocusedFeedId(null)}
        viewMode={viewMode}
        onToggleViewMode={cycleViewMode}
        readableTab={native ? readableTab : undefined}
        onChooseReadableTab={native ? chooseReadableTab : undefined}
        unreadOnly={native ? unreadOnly : undefined}
        onToggleUnreadOnly={native ? toggleUnreadOnly : undefined}
        anythingExpanded={anythingExpanded}
        onToggleExpandAll={native ? toggleExpandAll : undefined}
        sourceFilter={dayMode && viewMode === 'compact'
          ? (
            <>
              <ChipBlock
                size="sm"
                on={groupBy === 'themes'}
                onClick={toggleGroupBy}
                title={groupBy === 'themes' ? 'Grouped by theme, as the AI sorted the news (click to group by source)' : 'Group by theme, as the AI sorted the news'}
              >
                By theme
              </ChipBlock>
              <RssSourceFilterBlock options={inboxFeeds.map(feed => ({ feedId: feed.feedId, title: feed.feedTitle }))} chosen={sourceFilter} onChange={chooseSourceFilter} />
            </>
          )
          : undefined}
      />}

      {/* Delete-mode hint */}
      {deleteMode && (
        <div className="shrink-0 border-b border-destructive-vivid/20 bg-destructive-vivid/5 px-3 py-1.5 text-caption text-destructive-strong">
          {pendingDeleteIds.size === 0
            ? 'Nothing selected. Tap an article to pick it, or cancel.'
            : `${pendingDeleteIds.size} article${pendingDeleteIds.size === 1 ? '' : 's'} selected. Tap any to deselect, then tap trash to delete.`}
        </div>
      )}

      {viewMode === 'reels' ? (
        <RssReelsBlock
          feeds={inboxFeeds}
          loadingFeedIds={loadingFeedIds}
          presetTags={presetTags}
          tagColors={tagColors}
          onOpen={(item) => handleItemClick(item, rssRowIdBlock('__reels__', item.id))}
          onMarkRead={(items) => setRssItemsReadBlock(items, true)}
          onUnmarkRead={(item) => setRssItemsReadBlock([item], false)}
          onToggleSaved={toggleRssItemSavedBlock}
          onToggleTag={toggleRssItemTagBlock}
          fullBleed={reelsFullBleed}
          headerActions={reelsFullBleed ? reelsHeaderActions : undefined}
        />
      ) : viewMode === 'timeline' ? timeline(inboxFeeds) : <div className="min-h-0 flex-1 overflow-y-auto">
        {/* Merged unread inbox — one flat queue across every source, so new
            articles can be read straight through without hunting per feed. */}
        {showUnreadInbox && !native && (
          <div>
            <button
              type="button"
              onClick={() => toggleFeedExpanded(RSS_UNREAD_INBOX_ID_BLOCK)}
              className="flex w-full items-center gap-1.5 border-b border-border/30 bg-primary/5 px-3 py-3 text-left text-label leading-4 hover:bg-primary/10"
            >
              {unreadInboxExpanded
                ? <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                : <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />}
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-primary" />
              <span className="min-w-0 flex-1 truncate font-medium">All Unread</span>
              <span className="shrink-0 text-caption tabular-nums text-muted-foreground">
                {unreadInboxEntries.filter(entry => !entry.item.read).length}
              </span>
            </button>
            {unreadInboxExpanded && unreadInboxEntries.map((entry, idx) => (
              <RssFeedItemRowBlock
                key={entry.item.id}
                item={entry.item}
                rowId={rssRowIdBlock(RSS_UNREAD_INBOX_ID_BLOCK, entry.item.id)}
                idx={idx}
                sourceLabel={entry.feedTitle}
                alsoInLabel={rssAlsoInLabelBlock(entry.alsoIn)}
                alsoInTitle={entry.alsoIn?.join(', ')}
                isSelected={selectedItemId === entry.item.id}
                isPendingDelete={false}
                deleteMode={false}
                handleItemClick={handleItemClick}
                onItemKeyDown={handleItemKeyDown}
                registerItemButton={registerItemButton}
                tagColors={tagColors}
              />
            ))}
          </div>
        )}

        {dayMode && (
          <RssDayListBlock
            days={dayInbox}
            dayTotals={dayTotals}
            foldedDays={foldedDays}
            toggleDayFolded={toggleDayFolded}
            foldedSources={foldedSources}
            toggleSourceFolded={toggleSourceFolded}
            onSourceFilter={chooseSourceFilter}
            selectedItemId={selectedItemId}
            pendingDeleteIds={deleteMode ? pendingDeleteIds : null}
            handleItemClick={handleItemClick}
            onItemKeyDown={handleItemKeyDown}
            registerItemButton={registerItemButton}
            tagColors={tagColors}
            onOpenDigest={onOpenDigest}
            onDigestKeyDown={handleDigestKeyDown}
            activeDigestKey={activeDigestKey}
          />
        )}
        {/* Group tree rendering */}
        {!dayMode && preferences && preferences.groups.length > 0 && !focusedFeedId && (
          <RssFeedTreeBlock
            tree={groupTree}
            feedResults={feeds}
            loadingFeedIds={loadingFeedIds}
            expandedFeedIds={expandedFeedIds}
            expandedGroupIds={expandedGroupIds}
            toggleFeedCollapsed={toggleCollapsed}
            toggleGroupCollapsed={toggleGroupCollapsed}
            setFocusedFeedId={setFocusedFeedId}
            deleteMode={deleteMode}
            selectedItemId={selectedItemId}
            pendingDeleteIds={pendingDeleteIds}
            handleItemClick={handleItemClick}
            onItemKeyDown={handleItemKeyDown}
            registerItemButton={registerItemButton}
            tagColors={tagColors}
            depth={0}
          />
        )}
        {/* Flat rendering (no groups or focused on single feed) */}
        {!dayMode && (!preferences || preferences.groups.length === 0 || focusedFeedId) && visibleFeeds.map(feed => (
          <RssFeedSectionBlock
            key={feed.feedId}
            feed={feed}
            loading={loadingFeedIds.has(feed.feedId)}
            collapsed={!expandedFeedIds.has(feed.feedId)}
            toggleCollapsed={toggleCollapsed}
            setFocusedFeedId={setFocusedFeedId}
            deleteMode={deleteMode}
            selectedItemId={selectedItemId}
            pendingDeleteIds={pendingDeleteIds}
            handleItemClick={handleItemClick}
            onItemKeyDown={handleItemKeyDown}
            registerItemButton={registerItemButton}
            tagColors={tagColors}
            depth={0}
          />
        ))}
      </div>}
    </div>
  )
}
