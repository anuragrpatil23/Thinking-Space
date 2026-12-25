import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import { useRssFeedsBlock } from '@/components/lego_blocks/hooks/shared/useRssFeedsBlock'
import { rssDaysUntilBlock, rssFeedsUntilBlock, useRssDaysReachedBlock } from '@/components/lego_blocks/hooks/shared/useRssDaysReachedBlock'
import type { useRssListChoicesBlock } from '@/components/lego_blocks/hooks/shared/useRssListChoicesBlock'
import { identityMemoBlock } from '@/services/lego_blocks/units/identityMemoBlock'
import { rssItemReadableBlock, rssReaderFeedsBlock } from '@/services/lego_blocks/units/rssFeedBlock'
import { rssChosenSourcesBlock, rssColumnSourcesBlock } from '@/services/lego_blocks/units/rssSourceColumnBlock'
import { buildRssDayInboxBlock, type RssDayInboxBlock } from '@/services/lego_blocks/units/rssStoryBlock'
import { localDayBlock, regroupRssDayInboxByThemeBlock } from '@/services/lego_blocks/units/rssTopicBlock'
import { loadRssTopicsOrch, readRssTopicsOrch, subscribeRssTopicsOrch } from '@/services/orchestrators/rssTopicOrch'

/**
 * What the feed panel lists: the store's articles narrowed by the choices made (Readable or Other, Unread, some
 * sources, one day), sorted into days with one row for each story. Of all days it holds those one has scrolled to.
 */
export function useRssPanelListBlock({ reading, day, removing, choices }: {
  /** The desktop's look, with its column of sources; else the phone's. */
  reading: boolean
  /** Only the articles of this day (YYYY-MM-DD, local). */
  day: string | null
  /** Read articles are being picked to go: Unread is off, so each one that would go shows. */
  removing: boolean
  choices: ReturnType<typeof useRssListChoicesBlock>
}) {
  const { feeds: allFeeds, preferences, sessionReadIds } = useRssFeedsBlock()
  const { readableTab, sourceFilter, groupBy } = choices
  const unreadOnly = choices.unreadOnly && !removing
  const feeds = useMemo(() => {
    const narrowed = allFeeds.map(feed => ({
      ...feed,
      items: feed.items.filter(item => rssItemReadableBlock(item) === (readableTab === 'readable')
        && (!unreadOnly || !item.read || sessionReadIds.has(item.id))
        && (!day || (Boolean(item.pubDate) && localDayBlock(new Date(item.pubDate as string)) === day))),
    }))
    return unreadOnly || day ? narrowed.filter(feed => feed.items.length > 0) : narrowed
  }, [allFeeds, readableTab, unreadOnly, sessionReadIds, day])
  // Feeds in groups marked excludeFromAllUnread stay in their own group but
  // are left out of every merged view (inbox, timeline, reels).
  // Other is where the teasers go that "Only readable" keeps out of the main list
  const inboxFeeds = useMemo(
    () => rssReaderFeedsBlock(feeds, preferences, { keepTeasers: readableTab === 'other' }),
    [feeds, preferences, readableTab],
  )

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
  const listed = useMemo(() => (removing ? filteredInboxFeeds.flatMap(feed => feed.items) : []), [removing, filteredInboxFeeds])
  // Grouping every day's stories is the costly step; deferred so a backlog
  // still streaming in never holds up scrolling or the keyboard.
  const deferredInboxFeeds = useDeferredValue(filteredInboxFeeds)
  // While read articles are being picked every one that would go shows
  const reached = useRssDaysReachedBlock(filteredInboxFeeds, { isGradual: day === null && !removing, key: `${readableTab}|${sourceFilter.join(',')}` })
  const { until } = reached
  // Remembered across visits, keyed on the store snapshot and the filters that
  // shape it, so returning to the list does not regroup every story
  const sourceInbox = useMemo<RssDayInboxBlock[]>(
    // An inbox by day across every source, sources inside each day, one row per story.
    // The day is a key too: without it, picking another day kept the last day's list
    () => identityMemoBlock('rss-day-inbox', [allFeeds, preferences, readableTab, unreadOnly, sessionReadIds, sourceFilter.join(','), day ?? '', until ?? '', deferredInboxFeeds === filteredInboxFeeds], () =>
        rssDaysUntilBlock(buildRssDayInboxBlock({ feeds: rssFeedsUntilBlock(deferredInboxFeeds, until), configs: preferences?.feeds ?? [], unreadOnly, sessionReadIds }), until)),
    [deferredInboxFeeds, filteredInboxFeeds, allFeeds, preferences, readableTab, unreadOnly, sessionReadIds, sourceFilter, day, until],
  )
  const byTheme = groupBy === 'themes'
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
    if (!unreadOnly) return null
    return identityMemoBlock('rss-day-totals', [allFeeds, preferences, readableTab, totalsFilter, until ?? ''], () => {
      const tabFeeds = allFeeds.map(feed => ({ ...feed, items: feed.items.filter(item => rssItemReadableBlock(item) === (readableTab === 'readable')) }))
      let base = rssReaderFeedsBlock(tabFeeds, preferences, { keepTeasers: readableTab === 'other' })
      const chosen = new Set(totalsFilter ? totalsFilter.split(',') : [])
      if (chosen.size > 0 && base.some(feed => chosen.has(feed.feedId))) base = base.filter(feed => chosen.has(feed.feedId))
      return new Map(buildRssDayInboxBlock({ feeds: rssFeedsUntilBlock(base, until), configs: preferences?.feeds ?? [] }).map(day => [day.day, { stories: day.storyCount, unread: day.unreadCount }]))
    })
  }, [unreadOnly, allFeeds, preferences, readableTab, totalsFilter, until])

  return {
    unreadOnly, byTheme,
    /** The narrowed feeds; those of the merged views; those of them from the chosen sources. */
    feeds, inboxFeeds, filteredInboxFeeds,
    columnSources, chosenSources, dayInbox, dayTotals, listed,
    /** How far down the days go, and how to go further. */
    reached,
  }
}
