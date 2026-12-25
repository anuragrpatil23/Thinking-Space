import { useEffect, useRef } from 'react'
import type { useRssListChoicesBlock } from '@/components/lego_blocks/hooks/shared/useRssListChoicesBlock'
import type { useRssPanelFoldsBlock } from '@/components/lego_blocks/hooks/shared/useRssPanelFoldsBlock'
import type { useRssPanelListBlock } from '@/components/lego_blocks/hooks/shared/useRssPanelListBlock'
import { localDayBlock } from '@/services/lego_blocks/units/rssTopicBlock'
import { rssRowIdBlock, type RssVisibleRowBlock } from '@/services/lego_blocks/units/rssRowsBlock'

/**
 * An article opened from elsewhere (the Overview's topics) is shown in the list: by theme, its day and group
 * open, marked and in view. It waits for its day to be there, and is done once; a new `nonce` asks again.
 */
export function useRssPanelFocusBlock({ focus, choices, list, folds, showRow }: {
  focus: { itemId: string; nonce: number } | null
  choices: ReturnType<typeof useRssListChoicesBlock>
  list: ReturnType<typeof useRssPanelListBlock>
  folds: ReturnType<typeof useRssPanelFoldsBlock>
  showRow: (row: RssVisibleRowBlock) => void
}) {
  const { byTheme, dayInbox } = list, { foldedDays, foldedSources, toggleDayFolded, toggleSourceFolded } = folds
  const pendingFocusRef = useRef<{ itemId: string; nonce: number } | null>(null)
  useEffect(() => {
    if (!focus) return
    pendingFocusRef.current = focus
    if (choices.groupBy !== 'themes') choices.setGroupBy('themes')
  }, [focus?.nonce]) // eslint-disable-line react-hooks/exhaustive-deps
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
        showRow({ rowId: rssRowIdBlock(`day:${d.day}`, story.lead.item.id), itemId: story.lead.item.id })
        return
      }
    }
    // On a day nobody has scrolled to
    const item = list.feeds.flatMap(feed => feed.items).find(({ id }) => id === pending.itemId)
    if (item?.pubDate) list.reached.reach(localDayBlock(new Date(item.pubDate)))
  }, [list.feeds, list.reached, dayInbox, byTheme, foldedDays, foldedSources, toggleDayFolded, toggleSourceFolded, showRow])
}
