// Dates and durations as short text, in the reader's own time zone. One copy
// for every surface that buckets work by local day: a UTC slice of an ISO
// string puts an evening sitting on tomorrow.

export const MONTH_SHORT_BLOCK = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** The local calendar day of an instant, as `YYYY-MM-DD`. Takes a Date, an ISO
 *  timestamp or epoch milliseconds. */
export function isoDayLocalBlock(value: Date | string | number): string {
  const d = new Date(value)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/** Hours on the clock from a local midnight to an instant, on past 24 for the day after. Where a thing stands
 *  among hour labels; how long it took is the plain difference. The two part on the days the clocks change. */
export function clockHoursSinceBlock(ms: number, midnightMs: number): number {
  const moved = new Date(midnightMs).getTimezoneOffset() - new Date(ms).getTimezoneOffset()
  return (ms - midnightMs + moved * 60_000) / 3_600_000
}

/** `on Jun 12`, or `across Jun 10 → Jun 12`, from days as `YYYY-MM-DD`. */
export function daysInWordsBlock(startIso: string, endIso: string): string {
  const words = (iso: string) => { const [, month, day] = iso.split('-').map(Number); return month && day ? `${MONTH_SHORT_BLOCK[month - 1]} ${day}` : iso }
  return startIso === endIso ? `on ${words(startIso)}` : `across ${words(startIso)} → ${words(endIso)}`
}

/** Local midnight of the Monday that starts the date's week. */
export function mondayOfBlock(date: Date): Date {
  const d = new Date(date)
  const dow = d.getDay()
  d.setDate(d.getDate() + (dow === 0 ? -6 : 1 - dow))
  d.setHours(0, 0, 0, 0)
  return d
}

/** Local time of day, the same in every region: `4:08pm`. For text that is stored, matched or sent to a model;
 *  what is drawn uses `formatTabTimeBlock`. */
export function clockTimeBlock(iso: string): string {
  const d = new Date(iso)
  const h = d.getHours()
  const m = d.getMinutes()
  const suffix = h < 12 ? 'am' : 'pm'
  const hour12 = h % 12 === 0 ? 12 : h % 12
  return `${hour12}:${String(m).padStart(2, '0')}${suffix}`
}

/** `2h 15m`, `3h`, `45m`, to the nearest minute. Nothing reads as `0m`. */
export function humanDurationBlock(ms: number): string {
  const m = Math.max(0, Math.round(ms / 60_000))
  if (m < 60) return `${m}m`
  const h = Math.floor(m / 60)
  const rem = m % 60
  return rem ? `${h}h ${rem}m` : `${h}h`
}

/** The same, but never under `1m`: for a summary of work that did happen. */
export function humanDurationMin1Block(ms: number): string {
  return humanDurationBlock(Math.max(60_000, ms))
}
