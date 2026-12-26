import { dayInFiguresBlock, readDayStyleBlock } from '@/services/lego_blocks/units/dayStyleBlock'
import { appLocaleBlock } from './regionFormatBlock'

/** Milliseconds as "45m", "2h", "2h 15m". The one way the app writes how long something took. */
export { humanDurationBlock as formatTabDurationBlock } from './localDateBlock'

// How a personal tab writes numbers, money and days for a person to read.
// One place, so every tab says "Dec 10" and "1,240" the same way. All of it
// follows the region chosen in Settings → Appearance (the device's own unless one was chosen).

const DAY_MS = 86_400_000

/** A `YYYY-MM-DD` day as a local date (not midnight UTC, which is the day before in the Americas). */
export function parseTabDayBlock(day: string | null | undefined): Date | null {
  const match = typeof day === 'string' ? /^(\d{4})-(\d{2})-(\d{2})/.exec(day) : null
  if (!match) return null
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  return Number.isNaN(date.getTime()) ? null : date
}

/** A local date as the `YYYY-MM-DD` a `date` field stores. */
export function toTabDayBlock(date: Date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** "Dec 10", or "Dec 10, 2025" when the year is not this one; 10/12/2026 for who has days in figures (`dayStyleBlock.ts`). Empty for no day. */
export function formatTabDayBlock(day: string | null | undefined, now: Date = new Date()): string {
  const date = parseTabDayBlock(day)
  if (!date) return ''
  if (readDayStyleBlock() === 'figures') return dayInFiguresBlock(toTabDayBlock(date))
  return date.toLocaleDateString(appLocaleBlock(), {
    month: 'short',
    day: 'numeric',
    ...(date.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }),
  })
}

/** "Friday, December 18", for a day whose place on the screen says the rest: a square of a calendar. */
export function formatTabDaySpokenBlock(day: string | null | undefined, now: Date = new Date()): string {
  const date = parseTabDayBlock(day)
  if (!date) return ''
  return date.toLocaleDateString(appLocaleBlock(), { weekday: 'long', month: 'long', day: 'numeric', ...(date.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }) })
}

/** "Today", "Yesterday", "Tomorrow", "in 3 days", "5 days ago", then the day itself past two weeks. */
export function formatTabDayFromNowBlock(day: string | null | undefined, now: Date = new Date()): string {
  const date = parseTabDayBlock(day)
  if (!date) return ''
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const days = Math.round((date.getTime() - today.getTime()) / DAY_MS)
  if (days === 0) return 'Today'
  if (days === 1) return 'Tomorrow'
  if (days === -1) return 'Yesterday'
  if (days > 1 && days <= 14) return `in ${days} days`
  if (days < -1 && days >= -14) return `${-days} days ago`
  return formatTabDayBlock(day, now)
}

/** The same inside a sentence: "Watered yesterday", "Watered Dec 10". `toLowerCase()` would write "dec 10". */
export function formatTabDayInSentenceBlock(day: string | null | undefined, now: Date = new Date()): string {
  return formatTabDayFromNowBlock(day, now).replace(/^(Today|Tomorrow|Yesterday)$/, word => word.toLowerCase())
}

/** An ISO time ("2026-12-10T09:30:00Z") as "just now", "12 min ago", "3 h ago", then the day. */
export function formatTabTimeAgoBlock(iso: string | null | undefined, now: Date = new Date()): string {
  const time = iso ? Date.parse(iso) : Number.NaN
  if (Number.isNaN(time)) return ''
  const minutes = Math.round((now.getTime() - time) / 60_000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} min ago`
  if (minutes < 60 * 24) return `${Math.floor(minutes / 60)} h ago`
  return formatTabDayBlock(toTabDayBlock(new Date(time)), now)
}

/**
 * "1,240" or "1,240.5"; "—" for nothing. Give `minDecimals` in a column of
 * numbers so they line up: (72, 1, 1) is "72.0", beside "71.9".
 */
export function formatTabNumberBlock(value: number | null | undefined, maxDecimals = 2, minDecimals = 0): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  return value.toLocaleString(appLocaleBlock(), { maximumFractionDigits: Math.max(maxDecimals, minDecimals), minimumFractionDigits: minDecimals })
}

/** Digits in groups, as a comma or a point sets them apart: "1,240", "12,34,567.5"; "0,500" is a half. */
const GROUPED = { ',': /^-?[1-9]\d{0,2}(,\d{2,3})*,\d{3}(\.\d*)?$/, '.': /^-?[1-9]\d{0,2}(\.\d{2,3})*\.\d{3}(,\d*)?$/ }

/**
 * A number as a person types it, or null when it is none (yet). "1,240" is over a thousand where the region
 * writes thousands so, and a little over one elsewhere; any other comma is the decimal point.
 */
export function readTabNumberBlock(text: string): number | null {
  const group = new Intl.NumberFormat(appLocaleBlock()).formatToParts(12345).find(part => part.type === 'group')?.value
  const words = text.trim()
  // "1.240" stays what it says: this field itself writes a decimal with a point.
  const isGrouped = group === ',' ? GROUPED[','].test(words) : group === '.' && words.includes(',') && GROUPED['.'].test(words)
  const plain = (isGrouped ? words.split(group!).join('') : words).replace(',', '.')
  return /\d/.test(plain) && /^-?\d*\.?\d*$/.test(plain) ? Number(plain) : null
}

/** "$1,240.50"; "—" for nothing. `decimals` 0 leaves the cents out: (1050, 'EUR', 0) is "€1,050". */
export function formatTabMoneyBlock(value: number | null | undefined, currency = 'USD', decimals?: number): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  return value.toLocaleString(appLocaleBlock(), { style: 'currency', currency, minimumFractionDigits: decimals, maximumFractionDigits: decimals })
}

/** 0.42 as "42%"; "—" for nothing. */
export function formatTabPercentBlock(fraction: number | null | undefined, maxDecimals = 0): string {
  if (fraction === null || fraction === undefined || !Number.isFinite(fraction)) return '—'
  return fraction.toLocaleString(appLocaleBlock(), { style: 'percent', maximumFractionDigits: maxDecimals })
}

/** "1 book", "3 books". */
export function formatTabCountBlock(count: number, one: string, many: string = `${one}s`): string {
  return `${count.toLocaleString(appLocaleBlock())} ${count === 1 ? one : many}`
}

/** The month a day is in: "July 2026", or "Jul" when short. */
export function formatTabMonthBlock(day: string, isShort = false): string {
  return new Date(`${day}T12:00:00`).toLocaleDateString(appLocaleBlock(), isShort ? { month: 'short' } : { month: 'long', year: 'numeric' })
}

const isClockOf24h = () => new Intl.DateTimeFormat(appLocaleBlock(), { hour: 'numeric' }).resolvedOptions().hour12 === false

/** A clock time as the region writes it: "9:30 PM", or "21:30". Short, for a chart: "9:30p". */
export function formatTabTimeBlock(at: string | number | Date, isShort = false): string {
  const time = new Date(at)
  if (Number.isNaN(time.getTime())) return ''
  if (!isShort || isClockOf24h()) return time.toLocaleTimeString(appLocaleBlock(), { hour: 'numeric', minute: '2-digit' })
  return `${time.getHours() % 12 || 12}:${String(time.getMinutes()).padStart(2, '0')}${time.getHours() < 12 ? 'a' : 'p'}`
}

/**
 * When something was said: "4:01 PM" today, "Yesterday, 4:01 PM", "Dec 17, 4:01 PM", and with the year when it is not this one.
 * It goes out of date at midnight: draw it again when `toTabDayBlock()` changes.
 */
export function formatTabDayTimeBlock(at: string | number | Date, now: Date = new Date()): string {
  const date = new Date(at)
  if (Number.isNaN(date.getTime())) return ''
  const day = toTabDayBlock(date)
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)
  const time = formatTabTimeBlock(date)
  if (day === toTabDayBlock(now)) return time
  return `${day === toTabDayBlock(yesterday) ? 'Yesterday' : formatTabDayBlock(day, now)}, ${time}`
}

/** The whole of it, for a tooltip: "Thursday, December 17, 2026 at 4:01 PM". */
export function formatTabFullTimeBlock(at: string | number | Date): string {
  const date = new Date(at)
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString(appLocaleBlock(), { dateStyle: 'full', timeStyle: 'short' })
}

/** An hour under a chart: "9p", or "21" where the region counts to 24. 25 is one at night. */
export function formatTabHourBlock(hour: number): string {
  const inDay = ((hour % 24) + 24) % 24
  return isClockOf24h() ? String(inDay) : `${inDay % 12 || 12}${inDay < 12 ? 'a' : 'p'}`
}
