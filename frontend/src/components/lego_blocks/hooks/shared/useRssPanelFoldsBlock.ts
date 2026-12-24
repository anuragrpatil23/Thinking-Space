import { useExpandedSetBlock } from '@/components/lego_blocks/hooks/shared/useExpandedSetBlock'
import type { RssFeedPreferencesBlock, RssFeedResultBlock } from '@/services/lego_blocks/units/rssFeedBlock'
import type { RssDayInboxBlock } from '@/services/lego_blocks/units/rssStoryBlock'

/**
 * What is open and what is folded in the feed panel, remembered on this device: feeds and their groups (closed
 * until opened), and in the list by day the days and the groups in them (open until folded).
 */
export function useRssPanelFoldsBlock({ dayMode, dayInbox, feeds, preferences }: {
  dayMode: boolean
  dayInbox: RssDayInboxBlock[]
  feeds: RssFeedResultBlock[]
  preferences: RssFeedPreferencesBlock | null
}) {
  const { expanded: expandedFeedIds, toggle: toggleFeedExpanded, setAll: setExpandedFeeds } = useExpandedSetBlock('ltm-rss-expanded-feeds')
  const { expanded: expandedGroupIds, toggle: toggleGroupExpanded, setAll: setExpandedGroups } = useExpandedSetBlock('ltm-rss-expanded-groups')
  const { expanded: foldedSources, toggle: toggleSourceFolded, setAll: setFoldedSources } = useExpandedSetBlock('ltm-rss-folded-sources')
  const { expanded: foldedDays, toggle: toggleDayFolded, setAll: setFoldedDays } = useExpandedSetBlock('ltm-rss-folded-days')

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

  return {
    expandedFeedIds, toggleFeedExpanded, expandedGroupIds, toggleGroupExpanded,
    foldedSources, toggleSourceFolded, foldedDays, toggleDayFolded,
    anythingExpanded, toggleExpandAll,
  }
}
