import { appLocaleBlock } from '@/services/lego_blocks/units/regionFormatBlock'
import { getStorageItem, removeStorageItemBlock, setStorageItem, STORAGE_KEYS } from '@/services/lego_blocks/units/storageKeyBlock'

// How days are written where the app writes them: `plain` is "Dec 26" on the screen and 2026-12-26 in a file, which
// every program and person reads the same way; `figures` is 26/12/2026 in both, in the order and with the marks of the
// region chosen (Settings, Appearance, "Dates in tables and files"), for whoever has other sheets like that.

export type DayStyleBlock = 'plain' | 'figures'

const DAY_STYLE_CHANGED_EVENT_BLOCK = 'thinkingspace:day-style-changed'

let held: DayStyleBlock | null = null
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => { if (event.key === null || event.key === STORAGE_KEYS.dayStyle) held = null })
}

/** For a table that is kept behind Settings: its rows are drawn anew when the choice changes. */
export function followDayStyleBlock(onChange: () => void): () => void {
  window.addEventListener(DAY_STYLE_CHANGED_EVENT_BLOCK, onChange)
  return () => window.removeEventListener(DAY_STYLE_CHANGED_EVENT_BLOCK, onChange)
}

/** Asked for each day of each row: the answer is kept. */
export const readDayStyleBlock = (): DayStyleBlock => (held ??= getStorageItem(STORAGE_KEYS.dayStyle) === 'figures' ? 'figures' : 'plain')

export function setDayStyleBlock(choice: DayStyleBlock): void {
  if (choice === 'figures') setStorageItem(STORAGE_KEYS.dayStyle, choice)
  else removeStorageItemBlock(STORAGE_KEYS.dayStyle)
  held = null
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(DAY_STYLE_CHANGED_EVENT_BLOCK))
}

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/
export const isDayBlock = (value: unknown): value is string => typeof value === 'string' && DAY.test(value)

/** The day as the region chosen under "Dates and numbers" writes it in figures: 26/12/2026, 12/26/2026, 26.12.2026. */
export function dayInFiguresBlock(day: string): string {
  const [, year, month, date] = DAY.exec(day) ?? []
  if (!year) return day
  const at = new Date(Date.UTC(Number(year), Number(month) - 1, Number(date)))
  // The thirty-first of February is no day: it is left as it stands.
  if (at.getUTCMonth() !== Number(month) - 1) return day
  return at.toLocaleDateString(appLocaleBlock(), { timeZone: 'UTC', year: 'numeric', month: '2-digit', day: '2-digit' })
}

/** For one file: what each day in it is written as. */
export function exportDayBlock(): (day: string) => string {
  return readDayStyleBlock() === 'figures' ? dayInFiguresBlock : day => day
}
