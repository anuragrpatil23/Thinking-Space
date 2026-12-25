import { useCallback, useMemo, useState } from 'react'
import { rssArticleKeyBlock } from '@/services/lego_blocks/units/rssDuplicateBlock'
import type { RssFeedItemBlock, RssFeedResultBlock } from '@/services/lego_blocks/units/rssFeedBlock'
import { localDayBlock } from '@/services/lego_blocks/units/rssTopicBlock'
import { shiftTabDayBlock } from '@/services/lego_blocks/units/tabDayCountBlock'

/** Days that are there before one scrolls, and how many more each time one nears the end. */
const DAYS_AT_ONCE = 2
/** A story's copies are at most two days apart by their headlines (rssStoryBlock). */
const COPY_DAYS = 2

const UNDATED = 'undated'
const dayOf = (item: RssFeedItemBlock): string => (item.pubDate && !Number.isNaN(Date.parse(item.pubDate)) ? localDayBlock(new Date(item.pubDate)) : UNDATED)
const isBefore = (day: string, until: string): boolean => until !== UNDATED && (day === UNDATED || day < until)

/**
 * The articles that decide what the days down to `until` hold: theirs, and the copies of them on older days. A
 * story stands on the day of its lead, so without an older copy it would first stand on one day and then on another.
 */
export function rssFeedsUntilBlock(feeds: RssFeedResultBlock[], until: string | null): RssFeedResultBlock[] {
  if (until === null || until === UNDATED) return feeds
  const near = shiftTabDayBlock(until, -COPY_DAYS)
  const keys = new Set(feeds.flatMap(feed => feed.items.filter(item => !isBefore(dayOf(item), near)).map(rssArticleKeyBlock)))
  return feeds.map(feed => ({ ...feed, items: feed.items.filter(item => !isBefore(dayOf(item), near) || keys.has(rssArticleKeyBlock(item))) }))
}

/** Those days themselves; what stands on an older one is drawn when that is reached. */
export const rssDaysUntilBlock = <Day extends { day: string }>(days: Day[], until: string | null): Day[] =>
  (until === null ? days : days.filter(({ day }) => !isBefore(day, until)))

/**
 * All days under one another, drawn only as far as one has scrolled. `key`: another list starts over. Not `isGradual`:
 * everything at once (`until` null).
 */
export function useRssDaysReachedBlock(feeds: RssFeedResultBlock[], { isGradual, key }: { isGradual: boolean; key: string }) {
  const [reached, setReached] = useState<{ key: string; until: string } | null>(null)
  const days = useMemo(() => (isGradual ? [...new Set(feeds.flatMap(feed => feed.items.map(dayOf)))].sort((a, b) => (a === UNDATED ? 1 : b === UNDATED ? -1 : b.localeCompare(a))) : []), [isGradual, feeds])
  const atFirst = days[Math.min(DAYS_AT_ONCE, days.length) - 1] ?? null
  const until = reached?.key === key && atFirst !== null && isBefore(reached.until, atFirst) ? reached.until : atFirst
  const later = useMemo(() => (until === null ? [] : days.filter(day => isBefore(day, until))), [days, until])
  const reachMore = useCallback(() => {
    if (later.length > 0) setReached({ key, until: later[Math.min(DAYS_AT_ONCE, later.length) - 1] })
  }, [later, key])
  /** As far as this day, and one more: only then is it known that a day without a story of its own has none. */
  const reach = useCallback((day: string) => {
    const at = days.findIndex(known => !isBefore(day, known) && known <= day)
    const next = days[Math.min((at < 0 ? days.length : at) + 1, days.length - 1)]
    if (next && until !== null && isBefore(next, until)) setReached({ key, until: next })
  }, [days, until, key])
  return useMemo(() => ({ until, later, reachMore, reach }), [until, later, reachMore, reach])
}
