// The rows of the feed panel: the merged inbox, every row on screen in the order the arrow keys walk them,
// where the timeline was scrolled to, and which look comes next. Pure.
import { collapseDuplicateRssEntriesBlock, type RssUnreadInboxEntryBlock } from '@/services/lego_blocks/units/rssDuplicateBlock'
import type { RssFeedGroupTreeNodeBlock, RssFeedResultBlock } from '@/services/lego_blocks/units/rssFeedBlock'
import type { RssDayInboxBlock } from '@/services/lego_blocks/units/rssStoryBlock'

/** How the feed panel is rendering its articles.
 *  - `compact`  — dense explorer tree, the desktop default.
 *  - `timeline` — spacious scrolling cards.
 *  - `reels`    — full-viewport one-article deck (phone only).
 */
export type RssViewModeBlock = 'compact' | 'timeline' | 'reels'

/** Next mode for the single cycling toggle. `reels` is skipped where the
 *  surface cannot give a card the whole viewport, so the button never lands on
 *  a mode that would not render. */
export function nextRssViewModeBlock(
  current: RssViewModeBlock,
  reelsAvailable: boolean,
): RssViewModeBlock {
  if (current === 'compact') return 'timeline'
  if (current === 'timeline') return reelsAvailable ? 'reels' : 'compact'
  return 'compact'
}

/** Synthetic feed id for the merged "All Unread" inbox section. Real feed ids
 *  come from `generateFeedIdBlock`, so this can never collide with one. */
export const RSS_UNREAD_INBOX_ID_BLOCK = '__unread_inbox__'

/** Newest first; undated items sink to the bottom rather than to the top. */
function sortRssEntriesByRecencyBlock(entries: RssUnreadInboxEntryBlock[]): RssUnreadInboxEntryBlock[] {
  return entries.sort((a, b) => {
    const aTime = a.item.pubDate ? new Date(a.item.pubDate).getTime() : NaN
    const bTime = b.item.pubDate ? new Date(b.item.pubDate).getTime() : NaN
    const aValid = !Number.isNaN(aTime)
    const bValid = !Number.isNaN(bTime)
    if (!aValid && !bValid) return 0
    if (!aValid) return 1
    if (!bValid) return -1
    return bTime - aTime
  })
}

/**
 * Build the merged "All Unread" inbox: every unread article across every feed,
 * newest first.
 *
 * `sessionReadIds` is what keeps the list usable. Opening an article marks it
 * read, and if the inbox dropped it immediately every row below would jump up
 * one while the user is reading. So items read during this session stay in
 * place (the row renders dimmed) until the next feed refresh rebuilds the list.
 */
export function buildUnreadInboxItemsBlock(
  feeds: RssFeedResultBlock[],
  sessionReadIds: Set<string>,
): RssUnreadInboxEntryBlock[] {
  const entries: RssUnreadInboxEntryBlock[] = []
  for (const feed of feeds) {
    for (const item of feed.items) entries.push({ item, feedTitle: feed.feedTitle })
  }
  // Collapse before filtering: an article is unread only if no copy of it has
  // been read.
  return sortRssEntriesByRecencyBlock(
    collapseDuplicateRssEntriesBlock(entries)
      .filter(({ item }) => !item.read || sessionReadIds.has(item.id)),
  )
}

/**
 * One rendered article row.
 *
 * `rowId` is section-scoped rather than just the item id, because the same
 * article shows up twice when the unread inbox and its own feed are both
 * expanded. Focus refs and arrow navigation key off `rowId` so the two copies
 * stay distinct; `itemId` is what actually gets opened.
 */
export interface RssVisibleRowBlock {
  rowId: string
  itemId: string
  /** In the list by day: the day and the group it stands in, `day|feedId`. */
  group?: string
}

export function rssRowIdBlock(sectionId: string, itemId: string): string {
  return `${sectionId}::${itemId}`
}

/**
 * Flatten every article row the panel is currently painting into one ordered
 * list — the sequence arrow keys and the reader's next/prev both walk.
 *
 * This must stay in lockstep with how `RssFeedPanelBlock` renders: the unread
 * inbox comes first when present, then grouped mode walks the tree (a group
 * contributes its own feeds before recursing into child groups) while
 * flat/focused mode walks `feeds` directly. A feed contributes its items only
 * when it is expanded, and a group's whole subtree drops out when the group is
 * collapsed. Feeds with no fetched result are skipped, mirroring the
 * `if (!feed) return null` guard in the renderer.
 */
export function flattenVisibleRssRowsBlock(params: {
  unreadInbox: { expanded: boolean; itemIds: string[] } | null
  tree: RssFeedGroupTreeNodeBlock[] | null
  feeds: RssFeedResultBlock[]
  expandedFeedIds: Set<string>
  expandedGroupIds: Set<string>
}): RssVisibleRowBlock[] {
  const { unreadInbox, tree, feeds, expandedFeedIds, expandedGroupIds } = params
  const resultByFeedId = new Map(feeds.map(feed => [feed.feedId, feed]))
  const ordered: RssVisibleRowBlock[] = []

  if (unreadInbox?.expanded) {
    for (const itemId of unreadInbox.itemIds) {
      ordered.push({ rowId: rssRowIdBlock(RSS_UNREAD_INBOX_ID_BLOCK, itemId), itemId })
    }
  }

  const pushFeedItems = (feed: RssFeedResultBlock | undefined) => {
    if (!feed) return
    if (!expandedFeedIds.has(feed.feedId)) return
    for (const item of feed.items) {
      ordered.push({ rowId: rssRowIdBlock(feed.feedId, item.id), itemId: item.id })
    }
  }

  // Flat / focused mode: no group chrome, feeds render in array order.
  if (!tree) {
    for (const feed of feeds) pushFeedItems(feed)
    return ordered
  }

  const walk = (nodes: RssFeedGroupTreeNodeBlock[]) => {
    for (const node of nodes) {
      // The root node (group === null) has no header, so it is never collapsed.
      if (node.group && !expandedGroupIds.has(node.group.id)) continue
      for (const config of node.feeds) pushFeedItems(resultByFeedId.get(config.id))
      walk(node.children)
    }
  }
  walk(tree)
  return ordered
}

/** The same for the list by day: one row for each story of every day and group that is not folded. */
export function flattenRssDayRowsBlock(days: RssDayInboxBlock[], foldedDays: Set<string>, foldedSources: Set<string>): RssVisibleRowBlock[] {
  return days.filter(day => !foldedDays.has(day.day)).flatMap(day => day.sources.filter(source => !foldedSources.has(`${day.day}|${source.feedId}`)).flatMap(source => source.stories.map(story => ({
    rowId: rssRowIdBlock(`day:${day.day}`, story.lead.item.id),
    itemId: story.lead.item.id,
    group: `${day.day}|${source.feedId}`,
  }))))
}

/** One measured timeline card: where its top and bottom edges sit relative to
 *  the viewport, in the same coordinate space as the scroller's own top edge. */
export interface RssTimelineCardRectBlock {
  itemId: string
  top: number
  bottom: number
}

/** Where the reader was, expressed as an article plus how far that article had
 *  already scrolled past the top edge. Anchoring to an article rather than a
 *  pixel offset is what survives the backlog hydrating in underneath. */
export interface RssTimelineAnchorBlock {
  itemId: string
  offset: number
}

/**
 * Pick the card the timeline should anchor its scroll position to: the
 * top-most one still touching the viewport.
 *
 * Cards whose bottom edge has passed the scroller's top edge are fully scrolled
 * away and can't anchor anything. Among the rest the smallest `top` wins, which
 * is normally the card straddling the top edge — so `offset` comes back
 * negative and restoring reproduces the partial scroll exactly rather than
 * snapping to a card boundary.
 *
 * Returns null when nothing is on screen (an empty or not-yet-rendered list).
 */
export function pickRssTimelineAnchorBlock(
  scrollerTop: number,
  cards: Iterable<RssTimelineCardRectBlock>,
): RssTimelineAnchorBlock | null {
  let best: RssTimelineAnchorBlock | null = null
  for (const card of cards) {
    if (card.bottom <= scrollerTop) continue
    const offset = card.top - scrollerTop
    if (best === null || offset < best.offset) best = { itemId: card.itemId, offset }
  }
  return best
}
