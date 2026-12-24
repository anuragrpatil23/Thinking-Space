import { useExpandedSetBlock } from '@/components/lego_blocks/hooks/shared/useExpandedSetBlock'
import type { RssDayInboxBlock } from '@/services/lego_blocks/units/rssStoryBlock'

/** What is folded in the feed panel's list, remembered on this device: its days and the groups in them, open until folded. */
export function useRssPanelFoldsBlock(dayInbox: RssDayInboxBlock[]) {
  const { expanded: foldedSources, toggle: toggleSourceFolded, setAll: setFoldedSources } = useExpandedSetBlock('ltm-rss-folded-sources')
  const { expanded: foldedDays, toggle: toggleDayFolded, setAll: setFoldedDays } = useExpandedSetBlock('ltm-rss-folded-days')

  // One button opens every day and group, or closes them all
  const groupKeys = dayInbox.flatMap(d => d.sources.map(source => `${d.day}|${source.feedId}`))
  const anythingExpanded = dayInbox.some(d => !foldedDays.has(d.day) && d.sources.some(source => !foldedSources.has(`${d.day}|${source.feedId}`)))
  const toggleExpandAll = () => {
    // The folded days and groups of other days stay as they are
    const here = new Set([...groupKeys, ...dayInbox.map(d => d.day)])
    const elsewhere = [...foldedSources].filter(key => !here.has(key))
    setFoldedSources(anythingExpanded ? [...elsewhere, ...groupKeys] : elsewhere)
    if (!anythingExpanded) setFoldedDays([...foldedDays].filter(d => !here.has(d)))
  }

  return {
    foldedSources, toggleSourceFolded, foldedDays, toggleDayFolded,
    anythingExpanded, toggleExpandAll,
  }
}
