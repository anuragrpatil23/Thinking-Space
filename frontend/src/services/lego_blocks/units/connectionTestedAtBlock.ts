import { STORAGE_KEYS, getJsonStorageItem, setJsonStorageItem } from '@/services/lego_blocks/units/storageKeyBlock'

// When each connection in Settings ▸ Connections last answered a test, so its
// sheet can say "Last tested 5 minutes ago". Kept on this device only: it is
// not a roaming key, holds no key or token, and is never written to the vault.

type TestedAtMapBlock = Record<string, number>

export function readConnectionTestedAtBlock(id: string): number | null {
  const map = getJsonStorageItem<TestedAtMapBlock>(STORAGE_KEYS.connectionsLastTested, {})
  const at = map && typeof map === 'object' ? map[id] : undefined
  return typeof at === 'number' && Number.isFinite(at) ? at : null
}

export function noteConnectionTestedBlock(id: string, at: number = Date.now()): void {
  const map = getJsonStorageItem<TestedAtMapBlock>(STORAGE_KEYS.connectionsLastTested, {})
  setJsonStorageItem(STORAGE_KEYS.connectionsLastTested, { ...(map && typeof map === 'object' ? map : {}), [id]: at })
}

export function forgetConnectionTestedBlock(id: string): void {
  const map = { ...getJsonStorageItem<TestedAtMapBlock>(STORAGE_KEYS.connectionsLastTested, {}) }
  delete map[id]
  setJsonStorageItem(STORAGE_KEYS.connectionsLastTested, map)
}

/** "just now", "5 minutes ago", "3 hours ago", "yesterday", "4 days ago", or the date. */
export function testedAgoBlock(at: number, now: number = Date.now()): string {
  const minutes = Math.floor(Math.max(0, now - at) / 60_000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? '' : 's'} ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`
  const days = Math.floor(hours / 24)
  if (days === 1) return 'yesterday'
  if (days < 7) return `${days} days ago`
  return new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
}
