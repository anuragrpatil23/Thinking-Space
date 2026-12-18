import { STORAGE_KEYS, getStorageItem, setStorageItem } from './storageKeyBlock'

// Whether the Explorer numbers the items of the open folder (1, 2, 3 … on each folder icon and
// beside each file; numberedFolderBlock picks the folder). Off unless the person turns it on in
// Settings → Explorer; kept per device.

export const EXPLORER_NUMBERS_CHANGED_EVENT_BLOCK = 'thinkingspace:explorer-numbers-changed'

export function areExplorerNumbersShownBlock(): boolean {
  return getStorageItem(STORAGE_KEYS.explorerNumbersShown) === 'on'
}

export function setExplorerNumbersShownBlock(shown: boolean): void {
  setStorageItem(STORAGE_KEYS.explorerNumbersShown, shown ? 'on' : 'off')
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(EXPLORER_NUMBERS_CHANGED_EVENT_BLOCK))
}
