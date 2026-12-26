import { appLocaleBlock } from '@/services/lego_blocks/units/regionFormatBlock'
import { getStorageItem, removeStorageItemBlock, setStorageItem, STORAGE_KEYS } from '@/services/lego_blocks/units/storageKeyBlock'

// How a day is written in a file the app exports: 2026-12-26, which every program and person reads the same way, or as
// the person writes it (Settings, Appearance, "Dates in exported files"), for whoever has other sheets like that.

export type ExportDaysBlock = 'plain' | 'mine'

export const readExportDaysBlock = (): ExportDaysBlock => (getStorageItem(STORAGE_KEYS.exportDays) === 'mine' ? 'mine' : 'plain')

export function setExportDaysBlock(choice: ExportDaysBlock): void {
  if (choice === 'mine') setStorageItem(STORAGE_KEYS.exportDays, choice)
  else removeStorageItemBlock(STORAGE_KEYS.exportDays)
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
  return readExportDaysBlock() === 'mine' ? dayInFiguresBlock : day => day
}
