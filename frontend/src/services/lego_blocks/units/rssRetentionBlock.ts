import { STORAGE_KEYS, getJsonStorageItem, setJsonStorageItem } from './storageKeyBlock'

// How many days the Feed keeps an article (Settings, Feed). Kept on this device.

const DEFAULT_DAYS = 30

export function getRssRetentionDaysBlock(): number {
  const days = getJsonStorageItem<number>(STORAGE_KEYS.rssFeedRetentionDays, DEFAULT_DAYS)
  return typeof days === 'number' && days > 0 ? days : DEFAULT_DAYS
}

export function setRssRetentionDaysBlock(days: number): void {
  setJsonStorageItem(STORAGE_KEYS.rssFeedRetentionDays, days)
}
