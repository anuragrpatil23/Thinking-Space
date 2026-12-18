// Vault sync exclusion registry — vault-relative path prefixes that the
// indexer (walk + parse + IndexedDB cache) should skip. Files at excluded
// prefixes still live on disk and remain accessible across devices, but
// they don't get indexed, parsed, or trigger sync churn.
//
// Primary use case: high-frequency app-data writes (e.g. Webull tick/quote
// snapshots) where the data belongs in the vault for cross-device access
// but has no business being a first-class hierarchy node.

//
// Two sources: the prefixes stored on this device (extensions such as Webull
// add them), and the data folders personal tabs declare `indexed: false`
// (tabDataFoldersBlock.ts), which come with the tab's code on every device.
// Only the stored ones go into the vault's managed .gitignore: a tab's data
// stays in the vault's history unless the person says otherwise.

import { getJsonStorageItem, setJsonStorageItem, STORAGE_KEYS } from './storageKeyBlock'
import { unindexedTabDataFoldersBlock } from './tabDataFoldersBlock'

function normalizePrefix(value: string): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
    .replace(/\/+$/, '')
    .trim()
  return trimmed.length > 0 ? trimmed : null
}

function readRaw(): string[] {
  const raw = getJsonStorageItem<unknown>(STORAGE_KEYS.vaultSyncExcludedPrefixes, [])
  if (!Array.isArray(raw)) return []
  const out: string[] = []
  const seen = new Set<string>()
  for (const entry of raw) {
    const normalized = normalizePrefix(typeof entry === 'string' ? entry : '')
    if (!normalized || seen.has(normalized)) continue
    seen.add(normalized)
    out.push(normalized)
  }
  return out
}

function writeRaw(prefixes: string[]): void {
  setJsonStorageItem(STORAGE_KEYS.vaultSyncExcludedPrefixes, prefixes)
}

/** Every prefix the indexer skips: the stored ones and the tabs' unindexed data folders. */
export function getSyncExcludedPathPrefixes(): string[] {
  const stored = readRaw()
  const fromTabs = unindexedTabDataFoldersBlock().filter(prefix => !stored.includes(prefix))
  return fromTabs.length > 0 ? [...stored, ...fromTabs] : stored
}

/** Only the prefixes stored on this device: what the managed .gitignore lists. */
export function getStoredSyncExcludedPathPrefixes(): string[] {
  return readRaw()
}

/** Returns the normalized prefix that was added, or null if no change. */
export function addSyncExcludedPathPrefix(prefix: string): string | null {
  const normalized = normalizePrefix(prefix)
  if (!normalized) return null
  const current = readRaw()
  if (current.includes(normalized)) return null
  current.push(normalized)
  writeRaw(current)
  return normalized
}

/** Returns true if a prefix was removed. */
export function removeSyncExcludedPathPrefix(prefix: string): boolean {
  const normalized = normalizePrefix(prefix)
  if (!normalized) return false
  const current = readRaw()
  const next = current.filter(p => p !== normalized)
  if (next.length === current.length) return false
  writeRaw(next)
  return true
}

export function isPathSyncExcluded(path: string, prefixes?: string[]): boolean {
  const list = prefixes ?? getSyncExcludedPathPrefixes()
  if (list.length === 0) return false
  const normalized = normalizePrefix(path)
  if (!normalized) return false
  for (const prefix of list) {
    if (normalized === prefix || normalized.startsWith(`${prefix}/`)) return true
  }
  return false
}
