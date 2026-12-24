import { useCallback, useMemo, useState } from 'react'
import { buildRssCalendarWeeksBlock, buildRssTimelineDayGroupsBlock, rssItemDayKeyBlock, rssMonthOfDayKeyBlock } from '@/services/lego_blocks/units/rssDayBlock'
import { rssDeckDayCountsBlock } from '@/services/lego_blocks/units/rssDeckBlock'
import type { RssUnreadInboxEntryBlock } from '@/services/lego_blocks/units/rssDuplicateBlock'

/* The deck by day: which day the reader is in, what is left of it, and the
   calendar. The deck is chronological, so a day is a contiguous run of cards. */
export function useRssDeckDaysBlock(entries: RssUnreadInboxEntryBlock[], activeIndex: number) {
  const [pickerOpen, setPickerOpen] = useState(false)
  /** Null: the month of the day being read. */
  const [visibleMonth, setVisibleMonth] = useState<{ year: number; monthIndex: number } | null>(null)

  const startOfDay = useMemo(() => new Map(
    buildRssTimelineDayGroupsBlock(entries.map(entry => entry.item.pubDate)).map(group => [group.key, group.firstIndex]),
  ), [entries])
  const activeDayKey = rssItemDayKeyBlock(entries[activeIndex]?.item.pubDate ?? null) ?? '__undated__'

  /** Unread and total per day, both over the deck as it stands. The stack size
   *  is fixed; only the unread half moves, and it only ever moves down. */
  const counts = useMemo(() => rssDeckDayCountsBlock(entries), [entries])

  const { year, monthIndex } = visibleMonth ?? rssMonthOfDayKeyBlock(activeDayKey)
  const weeks = useMemo(() => buildRssCalendarWeeksBlock(year, monthIndex, counts), [year, monthIndex, counts])
  const shiftMonth = useCallback((delta: number) => {
    setVisibleMonth(current => {
      const base = current ?? rssMonthOfDayKeyBlock(activeDayKey)
      const date = new Date(base.year, base.monthIndex + delta, 1)
      return { year: date.getFullYear(), monthIndex: date.getMonth() }
    })
  }, [activeDayKey])

  return {
    activeDayKey,
    activeCounts: counts.get(activeDayKey) ?? { unread: 0, total: 0 },
    /** Day key to the first card of that day. */
    startOfDay,
    pickerOpen,
    setPickerOpen,
    calendar: { year, monthIndex, weeks, shiftMonth },
  }
}

export type RssDeckDaysBlock = ReturnType<typeof useRssDeckDaysBlock>
