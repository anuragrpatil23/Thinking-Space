import type { DayDetail, MonthData, SectionMonthData } from '@/services/lego_blocks/units/typesBlock'
import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import {
  getMonthActivity as scanMonthActivity,
  getDayActivity as scanDayActivity,
  getSectionMonthActivity as scanSectionMonthActivity,
} from '@/services/lego_blocks/integrations/fileActivityBlock'
import { getJsonStorageItem, getStorageItem, setJsonStorageItem, setStorageItem, STORAGE_KEYS } from '@/services/lego_blocks/units/storageKeyBlock'

// ── Ignored paths settings ──

export function readFileActivityIgnoredPaths(): string[] {
  const raw = getJsonStorageItem<string[]>(STORAGE_KEYS.fileActivityIgnoredPaths, [])
  if (!Array.isArray(raw)) return []
  return raw.filter(p => typeof p === 'string' && p.trim().length > 0).map(p => p.trim())
}

export function writeFileActivityIgnoredPaths(paths: string[]): void {
  const sanitized = paths.filter(p => typeof p === 'string' && p.trim().length > 0).map(p => p.trim())
  setJsonStorageItem(STORAGE_KEYS.fileActivityIgnoredPaths, sanitized)
}

/**
 * Take the vault's list, an empty one too: someone may have cleared it on another device. A list that was only
 * ever kept here, from before the vault had one, is not lost to an empty one: it is given back, to be saved there.
 */
export function adoptFileActivityIgnoredPathsOrch(fromVault: string[]): string[] | null {
  const local = readFileActivityIgnoredPaths()
  const isShared = getStorageItem(STORAGE_KEYS.fileActivityIgnoredShared) === 'true'
  // Not marked as shared until the vault is seen to have it: this save may fail.
  if (!isShared && fromVault.length === 0 && local.length > 0) return local
  setStorageItem(STORAGE_KEYS.fileActivityIgnoredShared, 'true')
  if (JSON.stringify(local) !== JSON.stringify(fromVault)) writeFileActivityIgnoredPaths(fromVault)
  return null
}

// ── Activity data fetchers ──

export async function getMonthActivity(year: number, month: number, ignoredPaths?: string[]): Promise<MonthData> {
  const fs = getVaultFS()
  const ignored = ignoredPaths ?? readFileActivityIgnoredPaths()
  return scanMonthActivity(fs, year, month, ignored)
}

export async function getDayActivity(date: string, ignoredPaths?: string[]): Promise<DayDetail> {
  const fs = getVaultFS()
  const ignored = ignoredPaths ?? readFileActivityIgnoredPaths()
  return scanDayActivity(fs, date, ignored)
}

export async function getSectionMonthActivity(
  year: number,
  month: number,
  section: string,
  ignoredPaths?: string[],
): Promise<SectionMonthData> {
  const fs = getVaultFS()
  const ignored = ignoredPaths ?? readFileActivityIgnoredPaths()
  return scanSectionMonthActivity(fs, year, month, section, ignored)
}
