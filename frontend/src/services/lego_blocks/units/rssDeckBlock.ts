// The reels deck, one article to a screen: which articles are in it and in what order, which card it has
// settled on, and what a swipe has read. Pure.
import { rssItemDayKeyBlock } from '@/services/lego_blocks/units/rssDayBlock'
import { collapseDuplicateRssEntriesBlock, type RssUnreadInboxEntryBlock } from '@/services/lego_blocks/units/rssDuplicateBlock'
import type { RssFeedResultBlock } from '@/services/lego_blocks/units/rssFeedBlock'

/** What decides membership of the reels deck.
 *  - `all`    — every article for the days in view. A stack you traverse.
 *  - `unread` — only what was unread when it entered. A pile that drains.
 *
 *  These are different objects, not two views of one. Conflating them is what
 *  produced a denominator that was neither: "unread, plus whatever I have read
 *  since I opened this", which drifts under the reader and means nothing.
 */
export type RssDeckFilterBlock = 'all' | 'unread'

/** Every article across every feed, newest day first and oldest first within
 *  a day — the stable ordering the deck traverses. Within a day it runs
 *  forward in time so an article arriving while the deck is open joins the
 *  end of its day instead of landing above the reader and pushing the card
 *  they are on down. Membership is decided by the caller's admission set, not by
 *  a live predicate, so a card never vanishes because it was just read. */
export function buildRssDeckEntriesBlock(
  feeds: RssFeedResultBlock[],
  /** Source filter. Empty or absent means every source. It is applied before
   *  duplicates collapse, so a filtered deck still holds every article its
   *  sources carry. */
  sourceIds?: Set<string>,
): RssUnreadInboxEntryBlock[] {
  const entries: RssUnreadInboxEntryBlock[] = []
  for (const feed of feeds) {
    if (sourceIds && sourceIds.size > 0 && !sourceIds.has(feed.feedId)) continue
    for (const item of feed.items) entries.push({ item, feedTitle: feed.feedTitle })
  }
  return sortRssDeckEntriesBlock(collapseDuplicateRssEntriesBlock(entries))
}

/** Day stacks newest first, each one oldest first; undated items sink to the
 *  bottom. */
function sortRssDeckEntriesBlock(entries: RssUnreadInboxEntryBlock[]): RssUnreadInboxEntryBlock[] {
  // Day and time are worked out once per article, not per comparison: the
  // deck runs to thousands of articles and this sort runs on the main thread.
  const keyed = entries.map(entry => ({
    entry,
    day: rssItemDayKeyBlock(entry.item.pubDate),
    time: entry.item.pubDate ? new Date(entry.item.pubDate).getTime() : 0,
  }))
  keyed.sort((a, b) => {
    if (a.day === null || b.day === null) return a.day === b.day ? 0 : a.day === null ? 1 : -1
    if (a.day !== b.day) return a.day < b.day ? 1 : -1
    return a.time - b.time
  })
  return keyed.map(k => k.entry)
}

/** The next unread article after this card, or the first one anywhere if there
 *  is none ahead: in a deck of everything most cards are already read, and the
 *  reader needs a way past them that is not 40 swipes. */
export function rssNextUnreadIndexBlock(entries: RssUnreadInboxEntryBlock[], from: number): number | null {
  const ahead = entries.findIndex((entry, index) => index > from && !entry.item.read)
  if (ahead >= 0) return ahead
  const anywhere = entries.findIndex(entry => !entry.item.read)
  return anywhere >= 0 ? anywhere : null
}

/** Unread and total per day, over whatever the deck currently holds. Both
 *  numbers come from the same list, so `unread <= total` always holds and the
 *  pair can be shown as one fraction without lying. */
export function rssDeckDayCountsBlock(
  entries: RssUnreadInboxEntryBlock[],
): Map<string, { unread: number; total: number }> {
  const counts = new Map<string, { unread: number; total: number }>()
  for (const entry of entries) {
    const key = rssItemDayKeyBlock(entry.item.pubDate) ?? '__undated__'
    const bucket = counts.get(key) ?? { unread: 0, total: 0 }
    bucket.total++
    if (!entry.item.read) bucket.unread++
    counts.set(key, bucket)
  }
  return counts
}

/**
 * Which card the deck is settled on, given each card's own laid-out top edge.
 *
 * The deck used to divide `scrollTop` by `clientHeight`, which assumes every
 * card is exactly the scroller's height. CSS says they are, but `clientHeight`
 * is a live viewport measurement and iOS changes it mid-scroll when the toolbar
 * collapses: `scrollTop` stays put while the divisor moves, so the ratio jumps.
 * That is what let the window's index and the commit's index disagree and put
 * the read cursor a card behind the one on screen.
 *
 * A card's own offset is a fact about the layout, not a measurement of the
 * window, so it cannot drift. `offsets` must be ascending.
 */
export function rssSettledCardIndexBlock(offsets: number[], scrollTop: number): number {
  if (offsets.length === 0) return 0
  let lo = 0
  let hi = offsets.length - 1
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (offsets[mid] < scrollTop) lo = mid + 1
    else hi = mid
  }
  // `lo` is the first card at or past the scroll position; the one before it may
  // still be nearer, which is what makes this "settled on" rather than "past".
  if (lo > 0 && Math.abs(offsets[lo - 1] - scrollTop) <= Math.abs(offsets[lo] - scrollTop)) {
    return lo - 1
  }
  return lo
}

/** What one settle of the reels deck means: which span of cards was read on the
 *  way, and where the traversal cursor sits.
 *
 *  The rule is DEPARTURE. A card is read once the reader moves off it, not the
 *  moment it appears — arriving marks it before it has been looked at, so a
 *  card would never show as new while it was on screen, and coming back to it
 *  could never show the transition.
 *
 *  Departure is only correct if the cursor and the landed index are measured
 *  the same way. They were not: the window used `round(ratio)` while the commit
 *  used a `floor(ratio + 0.25)` threshold, and once the deck drifted a fraction
 *  of a card the two disagreed. The cursor then trailed the visible card by
 *  one, so leaving card N committed card N-1 and every article appeared to need
 *  two swipes. One settled index now feeds both, which is what makes departure
 *  land on the first swipe.
 */
export interface RssTraversalStepBlock {
  /** Half-open [from, to) of indices passed over. Empty when nothing was read. */
  commitFrom: number
  commitTo: number
  nextCursor: number
}

export function rssTraversalStepBlock(
  cursor: number,
  landed: number,
  navigating: boolean,
): RssTraversalStepBlock {
  // A jump re-bases rather than reading its way across, and moving backward
  // reads nothing — those cards were passed forward earlier and counted then.
  if (navigating || landed <= cursor) {
    return { commitFrom: 0, commitTo: 0, nextCursor: landed }
  }
  return { commitFrom: cursor, commitTo: landed, nextCursor: landed }
}
