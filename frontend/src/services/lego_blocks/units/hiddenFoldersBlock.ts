import { getJsonStorageItem, setJsonStorageItem, STORAGE_KEYS } from '@/services/lego_blocks/units/storageKeyBlock'
import { tidyFolderListBlock } from '@/services/lego_blocks/units/vaultSyncExclusionsBlock'

// Folders the person does not want to see: gone from the file list, search, the graph, the last notes and wherever a
// folder is picked. They are still read into the index, unlike the folders left out of search: a link to a note in one
// opens it, and projects, activity and tabs that keep their files there go on. The list is in the vault's ui.json
// (vaultUiPreferencesOrch.ts); a copy is kept on this device, so that no hidden folder shows for a moment at the start.
// So what shows files to the person asks `isInHiddenFolderBlock`, a new place too, and what works with them does not.

let kept: readonly string[] | null = null
/** Shown for a while, by the line under the list: only in this window, and not after a restart. */
let areShown = false
const listeners = new Set<() => void>()
const tell = () => { for (const listener of [...listeners]) listener() }

if (typeof window !== 'undefined') {
  // Another window changed it
  window.addEventListener('storage', (event) => { if (event.key === null || event.key === STORAGE_KEYS.foldersHidden) { kept = null; tell() } })
}

export function followHiddenFoldersBlock(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

/** The same list until it changes. */
export const hiddenFoldersBlock = (): readonly string[] => (kept ??= tidyFolderListBlock(getJsonStorageItem<unknown>(STORAGE_KEYS.foldersHidden, [])))

/** As last read from the vault, or just saved. */
export function setHiddenFoldersBlock(folders: string[]): void {
  if (JSON.stringify(folders) === JSON.stringify(hiddenFoldersBlock())) return
  setJsonStorageItem(STORAGE_KEYS.foldersHidden, folders)
  kept = folders
  if (folders.length === 0) areShown = false
  tell()
}

export const areHiddenFoldersShownBlock = (): boolean => areShown
export function showHiddenFoldersBlock(shown: boolean): void {
  areShown = shown
  tell()
}

/** Whether a file or folder is a hidden folder, or in one. */
export function isInHiddenFolderBlock(path: string): boolean {
  return hiddenFoldersBlock().some(folder => path === folder || path.startsWith(`${folder}/`))
}

/** What of a folder's own folders is not hidden. The same list when that is all of them. */
export function withoutHiddenFoldersBlock(parent: string, names: string[]): string[] {
  if (hiddenFoldersBlock().length === 0) return names
  const left = names.filter(name => !isInHiddenFolderBlock(parent ? `${parent}/${name}` : name))
  return left.length === names.length ? names : left
}
