// What the reader did with an article (read, kept, tagged) when two copies of it meet: a file and its sync
// copy, the screen and a fresh fetch. A mark made anywhere is kept. Pure.
import type { RssFeedItemBlock, RssFeedResultBlock } from '@/services/lego_blocks/units/rssFeedBlock'
import { normalizeTagListBlock } from '@/services/lego_blocks/units/tagBlock'

/**
 * Reconcile two stored copies of the same article.
 *
 * iCloud sync produces conflict copies ("abc 2.md") holding an older snapshot
 * of the same `id`. The loader keys a map by that id, so whichever copy
 * resolved last used to win — nondeterministically, in parallel batches — and a
 * stale one could resurrect an article as unread hours after it was read.
 *
 * Read state is treated as monotonic: read somewhere means read. Two offline
 * devices cannot be ordered without a clock we do not keep, and between an
 * article that will not stay read and one that will not come back, the first is
 * what makes the queue untrustworthy. keep/important/tags merge the same way.
 */
export function mergeStoredRssItemsBlock(
  a: RssFeedItemBlock,
  b: RssFeedItemBlock,
): RssFeedItemBlock {
  const viewedAt = a.viewedAt ?? b.viewedAt
  const dismissedAt = a.dismissedAt ?? b.dismissedAt
  const tags = normalizeTagListBlock([...(a.tags ?? []), ...(b.tags ?? [])])
  return {
    ...a,
    title: a.title || b.title,
    link: a.link || b.link,
    description: a.description.length >= b.description.length ? a.description : b.description,
    pubDate: a.pubDate ?? b.pubDate,
    imageUrl: a.imageUrl ?? b.imageUrl,
    viewedAt,
    dismissedAt,
    read: Boolean(viewedAt || dismissedAt) || a.read || b.read,
    tags,
    keep: a.keep || b.keep,
    important: a.important || b.important,
    ...(a.textInCache || b.textInCache ? { textInCache: true } : {}),
    ...(a.aiSummary || b.aiSummary ? { aiSummary: a.aiSummary ?? b.aiSummary } : {}),
  }
}

/** Take `incoming`'s content but keep whichever copy is further along on
 *  state. Same monotonic direction as the conflict-copy merge: a read that
 *  exists somewhere is kept, and deliberate marks are never dropped. */
export function preserveRssItemStateBlock(
  current: RssFeedItemBlock,
  incoming: RssFeedItemBlock,
): RssFeedItemBlock {
  const viewedAt = current.viewedAt ?? incoming.viewedAt
  const dismissedAt = current.dismissedAt ?? incoming.dismissedAt
  return {
    ...incoming,
    viewedAt,
    dismissedAt,
    read: Boolean(viewedAt || dismissedAt) || current.read || incoming.read,
    tags: normalizeTagListBlock([...(current.tags ?? []), ...(incoming.tags ?? [])]),
    keep: current.keep || incoming.keep,
    important: current.important || incoming.important,
  }
}

/**
 * Union a batch of articles over the ones a feed already holds.
 *
 * A live fetch only returns the publisher's current window (a few dozen
 * articles), while the store also holds the hydrated retained backlog. Replacing
 * wholesale on every refresh would drop that backlog, making the list visibly
 * shrink and regrow — and clamping every scroller back to the top.
 *
 * `incomingWins` decides the collision rule: a live fetch result supersedes what
 * is on screen, whereas a page of retained cache must not clobber the live copy
 * or an optimistic update the reader just made.
 */
export function unionRssFeedItemsBlock(
  current: RssFeedItemBlock[],
  incoming: RssFeedItemBlock[],
  incomingWins: boolean,
): RssFeedItemBlock[] {
  const items = new Map(current.map(item => [item.id, item]))
  for (const item of incoming) {
    const existing = items.get(item.id)
    if (!incomingWins && existing) continue
    // A live fetch wins on CONTENT but never on state. Its read markers are
    // hydrated from the vault, and the vault write that follows a read is
    // fire-and-forget — so a refresh landing before that write completes used
    // to overwrite an optimistic read with a stale unread, silently undoing
    // what the reader had just done. Returning to the app triggers exactly
    // such a refresh, which is why a mark could vanish on coming back.
    items.set(item.id, existing ? preserveRssItemStateBlock(existing, item) : item)
  }
  return [...items.values()].sort(
    (a, b) => new Date(b.pubDate ?? 0).getTime() - new Date(a.pubDate ?? 0).getTime(),
  )
}

/**
 * Does this article's stored read state disagree with `read`?
 *
 * Reels treats read state as ONE fact across all three fields. The timeline
 * keeps them apart on purpose — it distinguishes a glance (`viewedAt`) from a
 * decision (`dismissedAt`) because its own signal is a dwell guess. Reels needs
 * no such distinction: a card owns the screen, so the swipe IS the decision.
 *
 * Checking all three rather than one is what keeps the lanes uncontaminated. An
 * article the timeline glanced carries `viewedAt` alone; guards keyed on
 * `dismissedAt` treated that as "nothing to do" and skipped it forever, so a
 * half-written article could never be repaired. Comparing against the full
 * target state makes a write idempotent when it agrees and corrective when it
 * does not.
 */
export function rssReadStateNeedsWriteBlock(item: RssFeedItemBlock, read: boolean): boolean {
  return (
    item.read !== read
    || Boolean(item.viewedAt) !== read
    || Boolean(item.dismissedAt) !== read
  )
}

/**
 * Apply an optimistic patch to specific articles across every feed.
 *
 * Feeds holding no matching article are returned by reference, and the whole
 * array is returned unchanged when nothing matched. React leans on that
 * identity: marking one article read must not re-render every other feed's rows.
 */
export function patchRssFeedItemsBlock(
  feeds: RssFeedResultBlock[],
  itemIds: Iterable<string>,
  patch: Partial<RssFeedItemBlock>,
): RssFeedResultBlock[] {
  const ids = new Set(itemIds)
  if (ids.size === 0) return feeds
  let changed = false
  const next = feeds.map(feed => {
    if (!feed.items.some(item => ids.has(item.id))) return feed
    changed = true
    return { ...feed, items: feed.items.map(item => (ids.has(item.id) ? { ...item, ...patch } : item)) }
  })
  return changed ? next : feeds
}

/**
 * Drop articles from every feed, preserving the identity of feeds that held
 * none of them (and of the array itself when nothing matched).
 */
export function dropRssFeedItemsBlock(
  feeds: RssFeedResultBlock[],
  itemIds: Iterable<string>,
): RssFeedResultBlock[] {
  const ids = new Set(itemIds)
  if (ids.size === 0) return feeds
  let changed = false
  const next = feeds.map(feed => {
    if (!feed.items.some(item => ids.has(item.id))) return feed
    changed = true
    return { ...feed, items: feed.items.filter(item => !ids.has(item.id)) }
  })
  return changed ? next : feeds
}
