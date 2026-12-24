// A feed, its articles and its groups: their shapes, the settings file they are read from, and which of a
// source's articles the reader's merged views show. Pure.
import { rssDayKeyBlock, rssItemDayKeyBlock } from '@/services/lego_blocks/units/rssDayBlock'
import { rssItemHasFeedTextBlock } from '@/services/lego_blocks/units/rssFeedTextBlock'

export interface RssFeedConfigBlock {
  id: string
  url: string
  title: string
  groupId?: string | null
  /** The feed's articles are written into the cache by an outside tool (for
   *  example one that has to log in first). The app shows the cached articles
   *  and never fetches the URL itself. */
  fetchedExternally?: boolean
  /** Whether this source reaches the merged views (All Unread, the timeline,
   *  the reels): always, only items whose full text the app has, or never. A
   *  paywalled source sits on 'readable' so its dead links stay out of the
   *  reels and its items come back on their own once their text is fetched.
   *  Missing means 'readable' (RSS_DEFAULT_MERGED_VIEWS_MODE_BLOCK). It is
   *  still readable under its own feed. */
  inMergedViews?: RssMergedViewsModeBlock
  /** How far the source is trusted. When several sources carry one story, the
   *  inbox shows it under the most trusted; nothing is hidden. Missing means
   *  'normal'. */
  trust?: 'high' | 'normal' | 'low'
}

export type RssMergedViewsModeBlock = 'show' | 'readable' | 'hidden'

/** A source nobody has set reaches the merged views only with articles the
 *  app can show in full: a teaser that opens a paywall is a dead end in the reels. */
export const RSS_DEFAULT_MERGED_VIEWS_MODE_BLOCK: RssMergedViewsModeBlock = 'readable'

export function rssMergedViewsModeBlock(feed: Pick<RssFeedConfigBlock, 'inMergedViews'>): RssMergedViewsModeBlock {
  return feed.inMergedViews ?? RSS_DEFAULT_MERGED_VIEWS_MODE_BLOCK
}

/** Sites whose articles stop at a paywall when opened directly. A link
 *  anywhere else opens to the article, so it counts as readable. */
export const RSS_PAYWALLED_HOSTS_BLOCK = [
  'wsj.com', 'dowjones.io', 'barrons.com', 'ft.com', 'bloomberg.com', 'nytimes.com',
  'economist.com', 'washingtonpost.com', 'wired.com', 'fortune.com', 'forbes.com',
  'theinformation.com', 'theatlantic.com', 'newyorker.com',
]

export function rssLinkPaywalledBlock(link: string): boolean {
  let host = ''
  try {
    host = new URL(link).hostname.toLowerCase()
  } catch {
    return false
  }
  return RSS_PAYWALLED_HOSTS_BLOCK.some(h => host === h || host.endsWith(`.${h}`))
}

/** The reader can show the article: its full text is in the cache, the feed
 *  ships whole articles, or the link is on a site without a paywall. */
export function rssItemReadableBlock(item: Pick<RssFeedItemBlock, 'textInCache' | 'description' | 'link'>): boolean {
  if (item.textInCache) return true
  if (!rssLinkPaywalledBlock(item.link)) return true
  return rssItemHasFeedTextBlock(item)
}

export interface RssFeedHealthBlock {
  feedId: string
  total: number
  readable: number
  /** Items published in the last `days` days, and how many of those are readable. */
  recent: number
  recentReadable: number
}

export interface RssDailyVolumeBlock {
  /** Local day, YYYY-MM-DD */
  day: string
  readable: number
  teaser: number
  /** Of `readable`, the ones in the reading list (`listIds`); 0 without it */
  inList: number
}

/**
 * Articles published per day over the last `days` days, split by whether the
 * app has them in full, and (given the reading list's item ids) how many of
 * those in full are in it.
 */
export function rssDailyVolumeBlock(feeds: RssFeedResultBlock[], now: Date, days = 30, listIds?: Set<string>): RssDailyVolumeBlock[] {
  const out: RssDailyVolumeBlock[] = []
  const index = new Map<string, RssDailyVolumeBlock>()
  for (let i = days - 1; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i)
    const row = { day: rssDayKeyBlock(d), readable: 0, teaser: 0, inList: 0 }
    out.push(row)
    index.set(row.day, row)
  }
  for (const feed of feeds) {
    for (const item of feed.items) {
      const row = index.get(rssItemDayKeyBlock(item.pubDate) ?? '')
      if (!row) continue
      if (rssItemReadableBlock(item)) {
        row.readable += 1
        if (listIds?.has(item.id)) row.inList += 1
      } else row.teaser += 1
    }
  }
  return out
}

/** How much of a source the app can actually show in full. */
export function rssFeedHealthBlock(feed: RssFeedResultBlock, now: Date, days = 7): RssFeedHealthBlock {
  const since = now.getTime() - days * 86_400_000
  let readable = 0
  let recent = 0
  let recentReadable = 0
  for (const item of feed.items) {
    const ok = rssItemReadableBlock(item)
    if (ok) readable += 1
    const at = item.pubDate ? Date.parse(item.pubDate) : NaN
    if (Number.isFinite(at) && at >= since) {
      recent += 1
      if (ok) recentReadable += 1
    }
  }
  return { feedId: feed.feedId, total: feed.items.length, readable, recent, recentReadable }
}

export interface RssFeedGroupBlock {
  id: string
  name: string
  parentGroupId: string | null
  /** Leave this group's feeds (and its subgroups' feeds) out of every merged
   *  view — the "All Unread" inbox, the timeline, the reels deck — and out of
   *  the header's unread count. They still show under their own group. For
   *  feeds that are read by a tool rather than by the user. */
  excludeFromAllUnread?: boolean
}

export interface RssFeedPreferencesBlock {
  schemaVersion: number
  feeds: RssFeedConfigBlock[]
  groups: RssFeedGroupBlock[]
  presetTags: string[]
  tagColors: Record<string, string>
}

export interface RssFeedGroupTreeNodeBlock {
  group: RssFeedGroupBlock | null
  feeds: RssFeedConfigBlock[]
  children: RssFeedGroupTreeNodeBlock[]
}

export interface RssFeedItemBlock {
  id: string
  feedId: string
  title: string
  link: string
  description: string
  pubDate: string | null
  /** Lead image for the article, when the feed offers one. Absolute URL, or
   *  null when the feed is text-only — the card falls back to the source mark. */
  imageUrl: string | null
  read: boolean
  /** Automatic, meaningful exposure in the timeline. This is a durable fact,
   * not a guess made from whether the article was opened. */
  viewedAt: string | null
  /** Explicit "I'm done with this" action. `read` is derived from either
   * viewedAt or dismissedAt so existing list surfaces remain simple. */
  dismissedAt: string | null
  tags: string[]
  keep: boolean
  important: boolean
  /** The full article text is already in the cache (a feed filled by an
   *  outside tool, or an item whose body a tool replaced with the full text,
   *  marked `textInCache: true` in its frontmatter). The reader shows that
   *  text instead of opening the link, which may need a login. */
  textInCache?: boolean
  /** The source's own summary of the story (some write one for each), not
   *  the AI's: shown where no AI summary has been written yet, and never
   *  counted as read by the AI. */
  sourceSummary?: string
  /** A short summary written by the AI that read the article (a derived
   *  record: the model and prompt version say how to rebuild it). */
  aiSummary?: RssAiSummaryBlock
}

export interface RssAiSummaryBlock {
  text: string
  model: string
  version: number
  /** ISO time it was written */
  at: string
  /** "Who; what happened", in a few words: what the story groups on */
  storyKey?: string
}

export interface RssFeedResultBlock {
  feedId: string
  feedTitle: string
  items: RssFeedItemBlock[]
  error: string | null
}

/** Deterministic hue per source, so a feed keeps one identity across every
 *  surface — the timeline row, the reels backdrop and the monogram agree. */
export function rssSourceHueBlock(feedTitle: string): number {
  let hash = 0
  for (let index = 0; index < feedTitle.length; index++) {
    hash = (hash * 31 + feedTitle.charCodeAt(index)) | 0
  }
  return Math.abs(hash) % 360
}

export function generateFeedIdBlock(): string {
  return `feed-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

export function generateGroupIdBlock(): string {
  return `rss-group-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

export function normalizeRssFeedPreferencesBlock(raw: unknown): RssFeedPreferencesBlock {
  if (Array.isArray(raw)) {
    // Legacy: plain array of feed configs
    return {
      schemaVersion: 1,
      feeds: raw.filter(isValidFeedConfig),
      groups: [],
      presetTags: [],
      tagColors: {},
    }
  }
  if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>
    return {
      schemaVersion: typeof obj.schemaVersion === 'number' ? obj.schemaVersion : 1,
      feeds: Array.isArray(obj.feeds) ? obj.feeds.filter(isValidFeedConfig) : [],
      groups: Array.isArray(obj.groups) ? obj.groups.filter(isValidGroup) : [],
      presetTags: Array.isArray(obj.presetTags)
        ? obj.presetTags.filter((t): t is string => typeof t === 'string')
        : [],
      tagColors: obj.tagColors && typeof obj.tagColors === 'object'
        ? obj.tagColors as Record<string, string>
        : {},
    }
  }
  return { schemaVersion: 1, feeds: [], groups: [], presetTags: [], tagColors: {} }
}

function isValidFeedConfig(item: unknown): item is RssFeedConfigBlock {
  return (
    item !== null &&
    typeof item === 'object' &&
    typeof (item as RssFeedConfigBlock).id === 'string' &&
    typeof (item as RssFeedConfigBlock).url === 'string' &&
    typeof (item as RssFeedConfigBlock).title === 'string'
  )
}

function isValidGroup(item: unknown): item is RssFeedGroupBlock {
  return (
    item !== null &&
    typeof item === 'object' &&
    typeof (item as RssFeedGroupBlock).id === 'string' &&
    typeof (item as RssFeedGroupBlock).name === 'string'
  )
}

export function buildFeedGroupTreeBlock(
  groups: RssFeedGroupBlock[],
  feeds: RssFeedConfigBlock[],
): RssFeedGroupTreeNodeBlock[] {
  const groupMap = new Map<string, RssFeedGroupBlock>(groups.map(g => [g.id, g]))

  // Build child → parent mapping
  const childGroupsByParent = new Map<string | null, RssFeedGroupBlock[]>()
  for (const group of groups) {
    const parentId = group.parentGroupId
    const list = childGroupsByParent.get(parentId) ?? []
    list.push(group)
    childGroupsByParent.set(parentId, list)
  }

  // Build feeds by group
  const feedsByGroup = new Map<string | null, RssFeedConfigBlock[]>()
  for (const feed of feeds) {
    const gid = feed.groupId && groupMap.has(feed.groupId) ? feed.groupId : null
    const list = feedsByGroup.get(gid) ?? []
    list.push(feed)
    feedsByGroup.set(gid, list)
  }

  function buildNode(group: RssFeedGroupBlock | null): RssFeedGroupTreeNodeBlock {
    const gid = group?.id ?? null
    return {
      group,
      feeds: feedsByGroup.get(gid) ?? [],
      children: (childGroupsByParent.get(gid) ?? []).map(child => buildNode(child)),
    }
  }

  // Root level: ungrouped feeds + root-level groups
  const rootFeeds = feedsByGroup.get(null) ?? []
  const rootGroups = childGroupsByParent.get(null) ?? []
  const rootChildren = rootGroups.map(g => buildNode(g))

  // If there are root-level feeds, wrap them in a single root node
  if (rootFeeds.length > 0 || rootChildren.length > 0) {
    return [{ group: null, feeds: rootFeeds, children: rootChildren }]
  }
  return []
}

/** The feeds as the merged views see them: sources kept out are dropped, and a
 *  'readable' source keeps only the items whose full text the app has. */
export function rssReaderFeedsBlock(
  feeds: RssFeedResultBlock[],
  preferences: Pick<RssFeedPreferencesBlock, 'groups' | 'feeds'> | null,
  /** Keep the teasers "Only readable" leaves out: the native list's Other tab is where they go */
  options: { keepTeasers?: boolean } = {},
): RssFeedResultBlock[] {
  if (!preferences) return feeds
  const excluded = rssFeedIdsExcludedFromAllUnreadBlock(preferences.groups, preferences.feeds)
  const modeById = new Map(preferences.feeds.map(f => [f.id, rssMergedViewsModeBlock(f)]))
  return feeds
    .filter(feed => !excluded.has(feed.feedId) && modeById.get(feed.feedId) !== 'hidden')
    .map(feed => (modeById.get(feed.feedId) === 'readable' && !options.keepTeasers
      ? { ...feed, items: feed.items.filter(rssItemReadableBlock) }
      : feed))
}

/** Feed ids that belong to a group marked `excludeFromAllUnread`, directly or
 *  through a parent group. */
export function rssFeedIdsExcludedFromAllUnreadBlock(
  groups: RssFeedGroupBlock[],
  feeds: RssFeedConfigBlock[],
): Set<string> {
  const byId = new Map(groups.map(g => [g.id, g]))
  const excludedGroup = (id: string | null | undefined): boolean => {
    const seen = new Set<string>()
    while (id && !seen.has(id)) {
      seen.add(id)
      const g = byId.get(id)
      if (!g) return false
      if (g.excludeFromAllUnread) return true
      id = g.parentGroupId
    }
    return false
  }
  const out = new Set<string>()
  for (const f of feeds) if (excludedGroup(f.groupId)) out.add(f.id)
  return out
}

/** Next/prev state for the open article, published by the feed panel so the
 *  reader can walk the same queue the list is showing. */
export interface RssArticleNavStateBlock {
  /** 1-based position of the open article within the visible row list. */
  position: number
  total: number
  hasPrev: boolean
  hasNext: boolean
  goPrev: () => void
  goNext: () => void
}
