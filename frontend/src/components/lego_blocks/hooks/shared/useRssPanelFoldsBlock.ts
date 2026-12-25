import { useExpandedSetBlock } from '@/components/lego_blocks/hooks/shared/useExpandedSetBlock'
import type { RssDayInboxBlock } from '@/services/lego_blocks/units/rssStoryBlock'

/** What is folded in the feed panel's list, remembered on this device: its days and the groups in them, open until folded. `later`: the days not drawn yet. */
export function useRssPanelFoldsBlock(dayInbox: RssDayInboxBlock[], later: readonly string[]) {
  const { expanded: foldedSources, toggle: toggleSourceFolded, setAll: setFoldedSources } = useExpandedSetBlock('ltm-rss-folded-sources')
  const { expanded: foldedDays, toggle: toggleDayFolded, setAll: setFoldedDays } = useExpandedSetBlock('ltm-rss-folded-days')

  // One button opens every day and group, or closes them all
  const groupKeys = dayInbox.flatMap(d => d.sources.map(source => `${d.day}|${source.feedId}`))
  const anythingExpanded = dayInbox.some(d => !foldedDays.has(d.day) && d.sources.some(source => !foldedSources.has(`${d.day}|${source.feedId}`)))
  const toggleExpandAll = () => {
    // The folded days and groups of other days stay as they are
    const here = new Set([...groupKeys, ...dayInbox.map(d => d.day), ...later])
    const elsewhere = [...foldedSources].filter(key => !here.has(key))
    setFoldedSources(anythingExpanded ? [...elsewhere, ...groupKeys] : elsewhere)
    // One not drawn yet has no groups to close, so it is closed itself
    if (!anythingExpanded) setFoldedDays([...foldedDays].filter(d => !here.has(d)))
    else if (later.length > 0) setFoldedDays([...new Set([...foldedDays, ...later])])
  }

  return {
    foldedSources, toggleSourceFolded, foldedDays, toggleDayFolded,
    anythingExpanded, toggleExpandAll,
  }
}
