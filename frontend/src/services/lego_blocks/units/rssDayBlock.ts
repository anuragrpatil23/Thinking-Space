// The day an article belongs to, in the reader's own calendar: day keys and labels, the timeline's day groups
// and the month laid out as weeks. Pure.
import { appLocaleBlock } from '@/services/lego_blocks/units/regionFormatBlock'
import { formatTabDayBlock } from '@/services/lego_blocks/units/tabFormatBlock'

/** The day a moment falls on, `YYYY-MM-DD`. Local, not UTC: "which day did I see this" is a local-calendar
 *  question, and a UTC key would split an evening's reading across two headers. */
export function rssDayKeyBlock(date: Date): string {
  const month = `${date.getMonth() + 1}`.padStart(2, '0')
  const day = `${date.getDate()}`.padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

/** The day of an article, or null when the feed gave no date. */
export function rssItemDayKeyBlock(pubDate: string | null): string | null {
  if (!pubDate) return null
  const date = new Date(pubDate)
  return Number.isNaN(date.getTime()) ? null : rssDayKeyBlock(date)
}

/** One day's worth of articles in the timeline, in list order. */
export interface RssTimelineDayGroupBlock {
  /** Local calendar day, `YYYY-MM-DD`. Stable key for scroll targets. */
  key: string
  label: string
  count: number
  /** Index of the day's first article in the full filtered list — what the
   *  rendered window has to reach before the day can be scrolled to. */
  firstIndex: number
}

function dayLabelBlock(key: string, now: Date): string {
  const [year, month, day] = key.split('-').map(Number)
  const date = new Date(year, month - 1, day)
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const diffDays = Math.round((today.getTime() - date.getTime()) / 86_400_000)
  if (diffDays === 0) return 'Today'
  if (diffDays === 1) return 'Yesterday'
  if (diffDays < 7) return date.toLocaleDateString(appLocaleBlock(), { weekday: 'long' })
  return date.toLocaleDateString(appLocaleBlock(), {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    ...(date.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }),
  })
}

/**
 * Collapse a date-sorted article list into day groups for headers and the
 * date jump.
 *
 * Assumes the input is already newest-first (the timeline's sort). Undated
 * articles sort to the end and collect under one trailing group rather than
 * being dropped — a feed with no dates would otherwise have no way to navigate.
 */
export function buildRssTimelineDayGroupsBlock(
  pubDates: (string | null)[],
  now: Date = new Date(),
): RssTimelineDayGroupBlock[] {
  const groups: RssTimelineDayGroupBlock[] = []
  for (let index = 0; index < pubDates.length; index++) {
    const key = rssItemDayKeyBlock(pubDates[index]) ?? '__undated__'
    const last = groups[groups.length - 1]
    if (last && last.key === key) {
      last.count++
      continue
    }
    groups.push({
      key,
      label: key === '__undated__' ? 'No date' : dayLabelBlock(key, now),
      count: 1,
      firstIndex: index,
    })
  }
  return groups
}

export interface RssCalendarCellBlock {
  key: string
  day: number
  unread: number
  total: number
}

/** Lay a month out as weeks of seven, Sunday first, padding the leading and
 *  trailing gaps with nulls so the grid stays rectangular. Counts are looked up
 *  per day rather than computed here, so the calendar and the date bar always
 *  read from one source. */
export function buildRssCalendarWeeksBlock(
  year: number,
  monthIndex: number,
  counts: Map<string, { unread: number; total: number }>,
): (RssCalendarCellBlock | null)[][] {
  const first = new Date(year, monthIndex, 1)
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate()
  const weeks: (RssCalendarCellBlock | null)[][] = []
  let week: (RssCalendarCellBlock | null)[] = Array.from({ length: first.getDay() }, () => null)

  for (let day = 1; day <= daysInMonth; day++) {
    const key = `${year}-${`${monthIndex + 1}`.padStart(2, '0')}-${`${day}`.padStart(2, '0')}`
    const bucket = counts.get(key) ?? { unread: 0, total: 0 }
    week.push({ key, day, unread: bucket.unread, total: bucket.total })
    if (week.length === 7) {
      weeks.push(week)
      week = []
    }
  }
  if (week.length > 0) {
    while (week.length < 7) week.push(null)
    weeks.push(week)
  }
  return weeks
}

export function rssMonthLabelBlock(year: number, monthIndex: number): string {
  return new Date(year, monthIndex, 1).toLocaleDateString(appLocaleBlock(), { month: 'long', year: 'numeric' })
}

/** Month a day key belongs to, for opening the calendar where the reader is. */
export function rssMonthOfDayKeyBlock(key: string, fallback: Date = new Date()): { year: number; monthIndex: number } {
  const [year, month] = key.split('-').map(Number)
  if (!year || !month) return { year: fallback.getFullYear(), monthIndex: fallback.getMonth() }
  return { year, monthIndex: month - 1 }
}

/** Calendar-date label for a day key, e.g. "Aug 21" (with the year once the
 *  day is outside the current one). Distinct from the timeline's relative
 *  label: "Friday" or "Yesterday" is useless for navigating a deep backlog,
 *  where every stack the reader jumps to is some weekday or other. */
export function rssDayDateLabelBlock(key: string, now: Date = new Date()): string {
  if (key === '__undated__') return 'No date'
  return formatTabDayBlock(key, now) || 'No date'
}
