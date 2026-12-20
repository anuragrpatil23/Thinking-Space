import { STORAGE_KEYS, getStorageItem, setStorageItem } from './storageKeyBlock'

// Whether the side rail writes each tab's name under its icon. Off unless the person turns it on
// in Settings → Navigation; kept per device, like the rail's other looks.

export const NAV_RAIL_LABELS_CHANGED_EVENT_BLOCK = 'thinkingspace:nav-rail-labels-changed'

export function areNavRailLabelsShownBlock(): boolean {
  return getStorageItem(STORAGE_KEYS.navRailLabelsShown) === 'on'
}

export function setNavRailLabelsShownBlock(shown: boolean): void {
  setStorageItem(STORAGE_KEYS.navRailLabelsShown, shown ? 'on' : 'off')
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(NAV_RAIL_LABELS_CHANGED_EVENT_BLOCK))
}
