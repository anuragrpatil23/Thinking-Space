// Subscribe to vault file changes this app did not make — an agent saving a
// note, Obsidian, iCloud bringing in another device's edit. Rides the watcher
// App starts for vault live refresh (`vaultWatcherBlock` in main, ref-counted per root),
// so this adds a listener, not a watcher. In a browser it hears only what another
// tab of the app saved; on the phone nothing.

import { isCapacitorNative, isElectron } from '@/services/lego_blocks/integrations/fsBlock'
import { onSavedInOtherTabBlock } from '@/services/lego_blocks/units/savedInOtherTabBlock'
import { wasRecentSelfWriteBlock } from '@/services/lego_blocks/units/selfWriteTrackerBlock'
import { getStoredVaultRoot } from '@/services/lego_blocks/units/storageKeyBlock'
import { withAppSlashesBlock } from '@/services/lego_blocks/units/windowsPathBlock'

export type VaultExternalChangeKind = 'add' | 'change' | 'unlink' | 'addDir' | 'unlinkDir'

export interface VaultExternalChange {
  kind: VaultExternalChangeKind
  /** Absolute path as the watcher reported it. */
  path: string
  /** Vault-relative path, or null when it falls outside the stored vault root. */
  relPath: string | null
}

/** Null when the path is outside the vault, '' for the vault folder itself: main lost count of what changed (`wholeFolderWatchBlock`). */
export function toVaultRelative(absPath: string, vaultRoot: string | null = getStoredVaultRoot()): string | null {
  if (!vaultRoot) return null
  const root = withAppSlashesBlock(vaultRoot, vaultRoot).replace(/\/+$/, '')
  if (!root) return null
  const path = withAppSlashesBlock(absPath, vaultRoot)
  if (path === root) return ''
  return path.startsWith(`${root}/`) ? path.slice(root.length + 1) : null
}

/** Whether changes in the vault can be heard here: only on the desktop. */
export function canHearVaultChangesBlock(): boolean {
  return typeof window !== 'undefined' && isElectron() && Boolean(window.electronAPI?.onVaultWatchEvent)
}

/** Every change in the vault, this app's own writes too. */
export function subscribeVaultChangesBlock(handler: (change: VaultExternalChange) => void): () => void {
  if (!canHearVaultChangesBlock()) return () => undefined
  return window.electronAPI!.onVaultWatchEvent!((event) => {
    if (event?.path) handler({ kind: event.kind, path: event.path, relPath: toVaultRelative(event.path) })
  })
}

export function subscribeExternalVaultChangesBlock(handler: (change: VaultExternalChange) => void): () => void {
  if (!isElectron() && !isCapacitorNative() && typeof BroadcastChannel !== 'undefined') {
    return onSavedInOtherTabBlock(path => handler({ kind: 'change', path, relPath: path }))
  }
  return subscribeVaultChangesBlock((change) => { if (!wasRecentSelfWriteBlock(change.path)) handler(change) })
}
