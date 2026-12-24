// Which days "What you worked on" is about: this week, or this set of three days and the one before. Pure.

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function mondayOf(date: Date): Date {
  const d = new Date(date)
  const dow = d.getDay()
  d.setDate(d.getDate() + (dow === 0 ? -6 : 1 - dow))
  d.setHours(0, 0, 0, 0)
  return d
}

function fmtMonthDay(d: Date): string {
  return `${MONTH_SHORT[d.getMonth()]} ${d.getDate()}`
}

export function isoLocalDateBlock(ms: number): string {
  const d = new Date(ms)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/** Every local date from `startMs` to `endMs`, oldest first. Capped so a long
 *  window cannot turn the day strip into a barcode. */
export function localDaysBetweenBlock(startMs: number, endMs: number, cap = 14): string[] {
  const out: string[] = []
  const d = new Date(startMs)
  d.setHours(12, 0, 0, 0)
  while (d.getTime() <= endMs && out.length < cap) {
    out.push(isoLocalDateBlock(d.getTime()))
    d.setDate(d.getDate() + 1)
  }
  return out
}

export interface WeekDigestWindowBlock {
  key: string
  heading: string
  label: string
  startMs: number
  endMs: number
}

// Default (week) mode: a single Monday-to-now window. Set mode: two
// separate windows — the current set (start-of-set → now) and the
// previous set (its full 1-3 day span, ending the day before the current
// set begins). Both use month-anchored set boundaries.
export function weekDigestWindowsBlock(todayIso: string, setMode: boolean): WeekDigestWindowBlock[] {
  // To the end of today, not to this moment: the window is kept, and work
  // done after it was made still belongs in it.
  const now = new Date(todayIso + 'T23:59:59.999')
  if (!setMode) {
    const start = mondayOf(now)
    return [
      {
        key: 'week',
        heading: 'This week',
        label: `${fmtMonthDay(start)} – ${fmtMonthDay(now)}`,
        startMs: start.getTime(),
        endMs: now.getTime(),
      },
    ]
  }
  // Current set: month-anchored 3-day window containing today.
  const day = now.getDate()
  const currentSetNum = Math.floor((day - 1) / 3) + 1
  const currentStart = new Date(
    now.getFullYear(),
    now.getMonth(),
    3 * (currentSetNum - 1) + 1,
  )
  currentStart.setHours(0, 0, 0, 0)

  // Previous set: either previous set of same month, or last set of the
  // previous month if we're currently on set 1.
  let prevYear = now.getFullYear()
  let prevMonth = now.getMonth()
  let prevSetNum: number
  if (currentSetNum > 1) {
    prevSetNum = currentSetNum - 1
  } else {
    prevMonth = now.getMonth() - 1
    const prevAnchor = new Date(now.getFullYear(), prevMonth, 1)
    prevYear = prevAnchor.getFullYear()
    prevMonth = prevAnchor.getMonth()
    const prevMonthLen = new Date(prevYear, prevMonth + 1, 0).getDate()
    prevSetNum = Math.ceil(prevMonthLen / 3)
  }
  const prevMonthLen = new Date(prevYear, prevMonth + 1, 0).getDate()
  const prevStartDay = 3 * (prevSetNum - 1) + 1
  const prevEndDay = Math.min(3 * prevSetNum, prevMonthLen)
  const prevStart = new Date(prevYear, prevMonth, prevStartDay)
  prevStart.setHours(0, 0, 0, 0)
  const prevEnd = new Date(prevYear, prevMonth, prevEndDay)
  prevEnd.setHours(23, 59, 59, 999)

  return [
    {
      key: 'current-set',
      heading: 'This set',
      label: `${fmtMonthDay(currentStart)} – ${fmtMonthDay(now)}`,
      startMs: currentStart.getTime(),
      endMs: now.getTime(),
    },
    {
      key: 'prev-set',
      heading: 'Previous set',
      label: `${fmtMonthDay(prevStart)} – ${fmtMonthDay(prevEnd)}`,
      startMs: prevStart.getTime(),
      endMs: prevEnd.getTime(),
    },
  ]
}
