import { appLocaleBlock } from './regionFormatBlock'
import { parseTabDayBlock, toTabDayBlock } from './tabFormatBlock'

// Counting with stored days (`YYYY-MM-DD`). By the calendar and never by hours: a day is 23 or 25
// of them twice a year. Writing a day for a person to read: tabFormatBlock.

const DAY_MS = 86_400_000

/** The day so many days later, or earlier with a minus: `shiftTabDayBlock(toTabDayBlock(), -30)`. */
export function shiftTabDayBlock(day: string, by: number): string {
  const date = parseTabDayBlock(day)
  if (!date) return day
  date.setDate(date.getDate() + by)
  return toTabDayBlock(date)
}

/** Whole days from one to the other: 0 for the same day, less than 0 when `to` is earlier. NaN when either is no day. */
export function tabDaysBetweenBlock(from: string | null, to: string | null): number {
  const [start, end] = [parseTabDayBlock(from), parseTabDayBlock(to)]
  return start && end ? Math.round((end.getTime() - start.getTime()) / DAY_MS) : NaN
}

/** The day the week of this day begins, as the person's region counts: a Sunday, a Monday or a Saturday. */
export function tabWeekStartBlock(day: string): string {
  const date = parseTabDayBlock(day)
  if (!date) return day
  // 1 is Monday and 7 is Sunday. Not every browser says it yet; Sunday then.
  const region = new Intl.Locale(appLocaleBlock() ?? navigator.language) as Intl.Locale & { weekInfo?: { firstDay?: number }; getWeekInfo?: () => { firstDay?: number } }
  const first = region.getWeekInfo?.().firstDay ?? region.weekInfo?.firstDay ?? 7
  return shiftTabDayBlock(day, -((date.getDay() - first + 7) % 7))
}
