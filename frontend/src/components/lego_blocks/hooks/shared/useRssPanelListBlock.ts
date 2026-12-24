import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import { useRssFeedsBlock } from '@/components/lego_blocks/hooks/shared/useRssFeedsBlock'
import type { useRssListChoicesBlock } from '@/components/lego_blocks/hooks/shared/useRssListChoicesBlock'
import { identityMemoBlock } from '@/services/lego_blocks/units/identityMemoBlock'
import { collapseDuplicateRssEntriesBlock } from '@/services/lego_blocks/units/rssDuplicateBlock'
import { buildFeedGroupTreeBlock, rssItemReadableBlock, rssReaderFeedsBlock, type RssFeedGroupTreeNodeBlock } from '@/services/lego_blocks/units/rssFeedBlock'
import { rssChosenSourcesBlock, rssColumnSourcesBlock } from '@/services/lego_blocks/units/rssSourceColumnBlock'
import { buildRssDayInboxBlock, type RssDayInboxBlock } from '@/services/lego_blocks/units/rssStoryBlock'
import { localDayBlock, regroupRssDayInboxByThemeBlock } from '@/services/lego_blocks/units/rssTopicBlock'
import { loadRssTopicsOrch, readRssTopicsOrch, subscribeRssTopicsOrch } from '@/services/orchestrators/rssTopicOrch'

/**
 * What the feed panel lists: the store's articles narrowed by the choices made (Readable or Other, Unread, some
 * sources, one day, one feed), and, in Feed's own look, sorted into days with one row for each story.
 */
export function useRssPanelListBlock({ native, reading, day, focusedFeedId, removing, choices }: {
  /** Feed's own look, on the phone or (`reading`) the desktop; else the Explorer's panel. */
  native: boolean
  reading: boolean
  /** Only the articles of this day (YYYY-MM-DD, local). */
  day: string | null
  /** Only this feed. */
  focusedFeedId: string | null
  /** Read articles are being picked to go: Unread is off, so each one that would go shows. */
  removing: boolean
  choices: ReturnType<typeof useRssListChoicesBlock>
}) {
  const { feeds: allFeeds, preferences, sessionReadIds } = useRssFeedsBlock()
  const { readableTab, sourceFilter, groupBy } = choices
  const unreadOnly = choices.unreadOnly && !removing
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
  const groupTree = useMemo<RssFeedGroupTreeNodeBlock[]>(() => {
    if (!preferences) return []
    return buildFeedGroupTreeBlock(preferences.groups, preferences.feeds)
  }, [preferences])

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
  const listed = useMemo(() => (removing ? (dayMode ? filteredInboxFeeds : visibleFeeds).flatMap(feed => feed.items) : []), [removing, dayMode, filteredInboxFeeds, visibleFeeds])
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

  // Counted per article, not per copy, so the number agrees with the inbox.
  const totalUnread = useMemo(
    () => collapseDuplicateRssEntriesBlock(
      inboxFeeds.flatMap(f => f.items.map(item => ({ item, feedTitle: f.feedTitle }))),
    ).filter(entry => !entry.item.read).length,
    [inboxFeeds],
  )

  return {
    unreadOnly, dayMode, byTheme,
    /** The narrowed feeds; those on show (one, when one is chosen); those of the merged views; those of them from the chosen sources. */
    feeds, visibleFeeds, inboxFeeds, filteredInboxFeeds,
    groupTree, columnSources, chosenSources, dayInbox, dayTotals, listed, totalUnread,
  }
}
