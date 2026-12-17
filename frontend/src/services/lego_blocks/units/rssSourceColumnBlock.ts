import { rssItemReadableBlock, rssReaderFeedsBlock, type RssFeedPreferencesBlock, type RssFeedResultBlock } from './rssFeedBlock'
import { localDayBlock } from './rssTopicBlock'

/** One source as F9's column names it. */
export interface RssColumnSourceBlock {
  feedId: string
  /** Without what follows a dash, a colon or a bracket: "Ars Technica - All content" is "Ars Technica" */
  name: string
  /** As the feed gives it, for the tooltip */
  title: string
  unread: number
  /** Why it did not load, when it did not */
  error: string | null
}

const shortNameBlock = (title: string): string =>
  title.replace(/\s*\(.*\)\s*$/, '').replace(/(:\s|\s[-–—|]\s).*$/, '').trim() || title

/**
 * The sources that have something on the day (read or not), in the person's
 * own order. Unread only fills the number: a source read to the end keeps its
 * place, so nothing under the pointer moves while reading. One that did not
 * load is listed whatever it has, to say so.
 */
export function rssColumnSourcesBlock(
  feeds: RssFeedResultBlock[],
  preferences: Pick<RssFeedPreferencesBlock, 'groups' | 'feeds'> | null,
  { readable, day }: { readable: boolean; day: string | null },
): RssColumnSourceBlock[] {
  const reader = rssReaderFeedsBlock(feeds, preferences, { keepTeasers: !readable })
  const named = new Map<string, number>()
  for (const feed of reader) named.set(shortNameBlock(feed.feedTitle), (named.get(shortNameBlock(feed.feedTitle)) ?? 0) + 1)
  return reader.flatMap(feed => {
    let count = 0
    let unread = 0
    for (const item of feed.items) {
      if (rssItemReadableBlock(item) !== readable) continue
      if (day && (!item.pubDate || localDayBlock(new Date(item.pubDate)) !== day)) continue
      count += 1
      if (!item.read) unread += 1
    }
    if (count === 0 && !feed.error) return []
    const short = shortNameBlock(feed.feedTitle)
    return [{ feedId: feed.feedId, name: named.get(short) === 1 ? short : feed.feedTitle, title: feed.feedTitle, unread, error: feed.error }]
  })
}

/** The chosen sources that are in the column; none of them there means all. */
export function rssChosenSourcesBlock(chosen: string[], sources: RssColumnSourceBlock[]): string[] {
  const here = new Set(sources.map(source => source.feedId))
  return chosen.filter(id => here.has(id))
}
