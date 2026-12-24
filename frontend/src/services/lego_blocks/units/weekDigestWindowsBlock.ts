// Which days "What you worked on" is about: this week, or this set of three days and the one before. Pure.
// Days as `YYYY-MM-DD`, first and last included. No moment of a clock: when a day begins is wakingDayBlock's to say.
import { isoDayLocalBlock, mondayOfBlock, MONTH_SHORT_BLOCK } from '@/services/lego_blocks/units/localDateBlock'

export interface WeekDigestWindowBlock {
  key: string
  heading: string
  label: string
  startIso: string
  endIso: string
}

/** Noon, where no change of the clock reaches. */
const dateOf = (iso: string) => new Date(`${iso}T12:00:00`)

function windowOf(key: string, heading: string, start: Date, end: Date): WeekDigestWindowBlock {
  const words = (day: Date) => `${MONTH_SHORT_BLOCK[day.getMonth()]} ${day.getDate()}`
  return { key, heading, label: `${words(start)} – ${words(end)}`, startIso: isoDayLocalBlock(start), endIso: isoDayLocalBlock(end) }
}

/** Every day of a window, oldest first. Capped so a long one cannot turn the day strip into a barcode. */
export function daysOfWindowBlock({ startIso, endIso }: Pick<WeekDigestWindowBlock, 'startIso' | 'endIso'>, cap = 14): string[] {
  const out: string[] = []
  for (const day = dateOf(startIso); isoDayLocalBlock(day) <= endIso && out.length < cap; day.setDate(day.getDate() + 1)) out.push(isoDayLocalBlock(day))
  return out
}

/** The first and last day of the set of three a day is in, counted from the first of its month. */
function setOf(day: Date): [Date, Date] {
  const first = day.getDate() - (day.getDate() - 1) % 3
  const monthEnd = new Date(day.getFullYear(), day.getMonth() + 1, 0).getDate()
  const at = (date: number) => new Date(day.getFullYear(), day.getMonth(), date, 12)
  return [at(first), at(Math.min(first + 2, monthEnd))]
}

/** `todayIso` as useTodayIsoBlock has it: after midnight it is still the day before, until the person has slept. */
export function weekDigestWindowsBlock(todayIso: string, setMode: boolean): WeekDigestWindowBlock[] {
  const today = dateOf(todayIso)
  if (!setMode) return [windowOf('week', 'This week', mondayOfBlock(today), today)]
  const [start] = setOf(today)
  const before = new Date(start)
  before.setDate(before.getDate() - 1)
  return [windowOf('current-set', 'This set', start, today), windowOf('prev-set', 'Previous set', ...setOf(before))]
}
