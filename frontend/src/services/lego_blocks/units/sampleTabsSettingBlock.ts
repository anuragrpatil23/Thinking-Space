import { STORAGE_KEYS, getStorageItem, setStorageItem } from '@/services/lego_blocks/units/storageKeyBlock'

// Whether the sample tabs (personal_extension/starter-tabs) show in the side
// rail. They are working examples for whoever is building a tab, not part of
// anyone's app, so they are hidden on every build, the dev server included (a
// person who builds their own copy runs one, and should not land on examples).
// Settings → Developer → "Show sample tabs" turns them on, on this device.
//
// The list of tabs is put together once, when the app loads, so a change takes
// effect at the next reload.

/** Off unless the person has turned them on. */
export function areSampleTabsShownBlock(): boolean {
  return getStorageItem(STORAGE_KEYS.sampleTabsShown) === 'on'
}

export function setSampleTabsShownBlock(shown: boolean): void {
  setStorageItem(STORAGE_KEYS.sampleTabsShown, shown ? 'on' : 'off')
}
