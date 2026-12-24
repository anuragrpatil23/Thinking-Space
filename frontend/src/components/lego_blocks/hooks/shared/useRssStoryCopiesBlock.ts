import { useCallback, useEffect, useRef } from 'react'
import { replaceRssItemBlock, setRssItemsReadBlock } from '@/components/lego_blocks/hooks/shared/useRssFeedsBlock'
import type { RssFeedItemBlock } from '@/services/lego_blocks/units/rssFeedBlock'
import type { RssDayInboxBlock } from '@/services/lego_blocks/units/rssStoryBlock'

/** How an article read in the reader comes back to the list: what changed is kept, for the story's other copies too. */
export function useRssStoryCopiesBlock(dayInbox: RssDayInboxBlock[]) {
  // The other copies of each story shown in the day inbox, by the lead's id:
  // reading the lead marks them read too, so the story does not come back.
  const storyOthersRef = useRef(new Map<string, RssFeedItemBlock[]>())
  const replaceWithStory = useCallback((updated: RssFeedItemBlock) => {
    replaceRssItemBlock(updated)
    const others = storyOthersRef.current.get(updated.id)
    if (updated.read && others?.some(other => !other.read)) setRssItemsReadBlock(others.filter(other => !other.read), true)
  }, [])
  useEffect(() => {
    const map = new Map<string, RssFeedItemBlock[]>()
    for (const day of dayInbox) for (const source of day.sources) for (const story of source.stories) {
      if (story.others.length > 0) map.set(story.lead.item.id, story.others.map(other => other.item))
    }
    storyOthersRef.current = map
  }, [dayInbox])
  return replaceWithStory
}
