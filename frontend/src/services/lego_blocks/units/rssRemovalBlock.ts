import type { RssFeedItemBlock } from './rssFeedBlock'
import type { RssStoryBlock } from './rssStoryBlock'

/** "Remove read articles" may take it: read, and neither kept, important nor tagged. */
export function rssItemRemovableBlock(item: RssFeedItemBlock): boolean {
  return item.read && !item.keep && !item.important && !(item.tags?.length)
}

/**
 * What would go now. Only articles the list holds count, so one that left it
 * stays, and so does one kept, marked or tagged since, unless the person
 * picked it by hand.
 */
export function rssRemovalPicksBlock(listed: RssFeedItemBlock[], picked: Set<string> | null, byHand: Set<string>): Set<string> {
  const picks = new Set<string>()
  for (const item of listed) {
    if (picked === null ? rssItemRemovableBlock(item) : picked.has(item.id) && (byHand.has(item.id) || rssItemRemovableBlock(item))) picks.add(item.id)
  }
  return picks
}

/** Of one story, the copies in other feeds that would go: each on its own state, whatever happens to the one shown. */
export function rssCopiesGoingBlock(story: RssStoryBlock, picks: Set<string>): number {
  return story.others.reduce((n, other) => n + (picks.has(other.item.id) ? 1 : 0), 0)
}

/** How many articles of these stories would go, copies included. */
export function rssStoriesGoingBlock(stories: RssStoryBlock[], picks: Set<string>): number {
  return stories.reduce((n, story) => n + (picks.has(story.lead.item.id) ? 1 : 0) + rssCopiesGoingBlock(story, picks), 0)
}
