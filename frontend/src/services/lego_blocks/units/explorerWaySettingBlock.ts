import { STORAGE_KEYS, getStorageItem, setStorageItem } from './storageKeyBlock'

// Whether the Explorer shows the way to the folder picked: the lines beside the rows, and a grey fill on each
// folder down to it. Off unless the person turns it on in Settings, Files; kept per device.

export const EXPLORER_WAY_CHANGED_EVENT_BLOCK = 'thinkingspace:explorer-way-changed'

export function isExplorerWayShownBlock(): boolean {
  return getStorageItem(STORAGE_KEYS.explorerWayShown) === 'on'
}

export function setExplorerWayShownBlock(shown: boolean): void {
  setStorageItem(STORAGE_KEYS.explorerWayShown, shown ? 'on' : 'off')
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(EXPLORER_WAY_CHANGED_EVENT_BLOCK))
}
