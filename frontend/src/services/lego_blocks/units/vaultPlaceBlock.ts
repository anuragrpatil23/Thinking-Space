// Where the folder with the notes is now. On the iPhone and iPad it may have been renamed or moved since it was
// chosen: the app goes on naming it as it was (`getStoredVaultRoot`), for all that is kept on the device is kept
// under that name, and the shell leads the name to where the folder is (VaultFolder.swift). This is for what a
// person reads or copies, and never a key.

import { getJsonStorageItem, getStoredVaultRoot, setJsonStorageItem, STORAGE_KEYS } from '@/services/lego_blocks/units/storageKeyBlock'

/** `known`: where the person was last told it is, while they have yet to be told of `place`. */
type KeptPlace = { root: string; place: string; known?: string }
const PICKED = /^cap-picker:/
const nameOf = (path: string) => path.split('/').filter(Boolean).pop() ?? ''
/** iOS names one folder with /private before it and without. */
const plain = (path: string) => path.replace(/^\/private(?=\/)/, '').replace(/\/+$/, '')

export function vaultPlaceBlock(): string {
  const root = getStoredVaultRoot() ?? ''
  const kept = getJsonStorageItem<KeptPlace | null>(STORAGE_KEYS.vaultPlace, null)
  return kept?.root === root && kept.place ? kept.place : root.replace(PICKED, '')
}

/** The folder that was just chosen, and what it is kept under: chosen before, and moved since, that is another path. */
export function vaultChosenBlock({ url, name }: { url: string; name: string }): string {
  const root = `cap-picker:${name}`
  setJsonStorageItem(STORAGE_KEYS.vaultPlace, { root, place: url })
  return root
}

/** What the shell says of where the folder is. Answers with what to tell the person when it is another place, until `vaultPlaceToldBlock`. */
export function vaultFoundAtBlock(place: string): string | null {
  const root = getStoredVaultRoot() ?? ''
  if (!PICKED.test(root) || !place) return null
  const kept = getJsonStorageItem<KeptPlace | null>(STORAGE_KEYS.vaultPlace, null)
  /** The last place the person knows of. */
  const known = (kept?.root === root && kept.known) || vaultPlaceBlock()
  if (plain(known) === plain(place)) {
    if (kept?.root === root && kept.known) setJsonStorageItem(STORAGE_KEYS.vaultPlace, { root, place })
    return null
  }
  setJsonStorageItem(STORAGE_KEYS.vaultPlace, { root, place, known })
  return nameOf(known) === nameOf(place)
    ? `Your folder “${nameOf(place)}” was moved. It is still open here.`
    : `Your folder is now “${nameOf(place)}”.`
}

/** It was on the screen, and is not said again. The app can be ended before that. */
export function vaultPlaceToldBlock(place: string): void {
  const kept = getJsonStorageItem<KeptPlace | null>(STORAGE_KEYS.vaultPlace, null)
  if (kept?.place === place) setJsonStorageItem(STORAGE_KEYS.vaultPlace, { root: kept.root, place })
}
