import { deleteDb } from '@/services/lego_blocks/integrations/dbBlock'
import { clearTabCacheBlock } from '@/services/lego_blocks/integrations/tabCacheStoreBlock'
import { STORAGE_KEYS, getStoredVaultRoot } from '../lego_blocks/units/storageKeyBlock'

const LAST_SYNC_STORAGE_KEY_ORCH = 'thinkingspace:lastSyncTimestamp'
const VAULT_INDEX_TRUST_KEY_ORCH = 'thinkingspace:vaultIndexTrusted'
const FS_HANDLE_DB_NAME_ORCH = 'ltm-fs-handles'

export interface ClearAppCacheOptionsOrch {
  preserveVaultRoot?: boolean
}

function removeStorageKeyOrch(key: string): void {
  try {
    if (typeof localStorage === 'undefined') return
    localStorage.removeItem(key)
  } catch {
    // Ignore local storage errors in restricted runtimes.
  }
}

function setStorageKeyOrch(key: string, value: string): void {
  try {
    if (typeof localStorage === 'undefined') return
    localStorage.setItem(key, value)
  } catch {
    // Ignore local storage errors in restricted runtimes.
  }
}

async function deleteIndexedDbOrch(name: string): Promise<void> {
  if (typeof indexedDB === 'undefined') return
  await new Promise<void>((resolve) => {
    const request = indexedDB.deleteDatabase(name)
    request.onsuccess = () => resolve()
    request.onerror = () => resolve()
    request.onblocked = () => resolve()
  })
}

/**
 * Throws away what search and the tabs built from the folder's files, so the next start builds it
 * again. Only caches the files can remake: no setting, sign-in or opened folder is touched.
 */
export async function clearSearchIndexOrch(): Promise<void> {
  removeStorageKeyOrch(LAST_SYNC_STORAGE_KEY_ORCH)
  removeStorageKeyOrch(VAULT_INDEX_TRUST_KEY_ORCH)
  await Promise.all([
    deleteDb(),
    clearTabCacheBlock().catch(() => {}),
  ])
}

/** Puts this device back as new: every choice and sign-in kept on it, and the caches. The folder's files are not touched. */
export async function clearAppCacheOrch(options: ClearAppCacheOptionsOrch = {}): Promise<void> {
  const preserveVaultRoot = options.preserveVaultRoot ?? true
  const vaultRoot = preserveVaultRoot ? getStoredVaultRoot() : null

  for (const key of Object.values(STORAGE_KEYS)) {
    removeStorageKeyOrch(key)
  }
  removeStorageKeyOrch(LAST_SYNC_STORAGE_KEY_ORCH)
  removeStorageKeyOrch(VAULT_INDEX_TRUST_KEY_ORCH)

  if (preserveVaultRoot && vaultRoot) {
    setStorageKeyOrch(STORAGE_KEYS.vaultRoot, vaultRoot)
  }

  await Promise.all([
    deleteDb().catch(() => {}),
    deleteIndexedDbOrch(FS_HANDLE_DB_NAME_ORCH).catch(() => {}),
    // What personal tabs kept to open fast; the vault holds the truth.
    clearTabCacheBlock().catch(() => {}),
  ])
}

export function hardRefreshOrch(): void {
  window.location.reload()
}
