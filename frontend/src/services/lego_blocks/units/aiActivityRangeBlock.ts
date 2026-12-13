// Which days the AI activity card is on, as a function of today. Pure, so a
// card left open overnight can ask again when the day changes.
import { isoDayLocalBlock, mondayOfBlock } from '@/services/lego_blocks/units/localDateBlock'

export interface IsoRangeBlock {
  startIso: string
  endIso: string
}

/** The days a named calendar range covers today; null for a range with fixed
 *  dates (a custom pick), which never moves. */
export function calendarRangeBlock(id: string, todayIso: string): IsoRangeBlock | null {
  const now = new Date(todayIso + 'T00:00:00')
  if (id === 'week') return { startIso: isoDayLocalBlock(mondayOfBlock(now)), endIso: todayIso }
  if (id === 'month') {
    return { startIso: isoDayLocalBlock(new Date(now.getFullYear(), now.getMonth(), 1)), endIso: todayIso }
  }
  if (id === 'lastweek') {
    const start = mondayOfBlock(now)
    start.setDate(start.getDate() - 7)
    const end = new Date(start)
    end.setDate(end.getDate() + 6)
    return { startIso: isoDayLocalBlock(start), endIso: isoDayLocalBlock(end) }
  }
  return null
}

/** Today, or the nearest day to it the range holds. */
export function anchorDayBlock(todayIso: string, range?: IsoRangeBlock | null): string {
  if (range && todayIso > range.endIso) return range.endIso
  if (range && todayIso < range.startIso) return range.startIso
  return todayIso
}

/** The day to show once the date has changed. A card that was on "today" moves
 *  to the new today; a day picked on purpose stays, unless the range has moved
 *  past it. */
export function dayAfterRolloverBlock(
  selected: string | null,
  previousTodayIso: string,
  todayIso: string,
  range: IsoRangeBlock,
): string | null {
  if (selected === null) return null
  const keep = selected !== previousTodayIso && selected >= range.startIso
  return keep ? selected : anchorDayBlock(todayIso, range)
}
