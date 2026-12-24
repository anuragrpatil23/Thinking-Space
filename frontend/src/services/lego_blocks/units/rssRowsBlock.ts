// The rows of the feed panel: every row on screen in the order the arrow keys walk them, where the timeline
// was scrolled to, and which look comes next. Pure.
import type { RssDayInboxBlock } from '@/services/lego_blocks/units/rssStoryBlock'

/** How the feed panel is rendering its articles.
 *  - `compact`  — the list by day, the default.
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

/**
 * One rendered article row.
 *
 * `rowId` is section-scoped rather than just the item id: a list may show an
 * article under more than one heading. Focus refs and arrow navigation key off `rowId` so the two copies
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

/** Every row of the list by day, in the order the arrow keys and the reader's next and previous walk them: one for
 *  each story of every day and group that is not folded. */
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
