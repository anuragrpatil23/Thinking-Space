import { STORAGE_KEYS, getJsonStorageItem, setJsonStorageItem } from '@/services/lego_blocks/units/storageKeyBlock'

// When each connection in Settings ▸ Accounts last answered a test, so its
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
