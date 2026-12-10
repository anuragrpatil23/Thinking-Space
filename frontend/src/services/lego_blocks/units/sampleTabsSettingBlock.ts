import { STORAGE_KEYS, getStorageItem, setStorageItem } from '@/services/lego_blocks/units/storageKeyBlock'

// Whether the sample tabs (personal_extension/starter-tabs) show in the side
// rail. They are working examples for whoever is building a tab, not part of
// anyone's app, so:
//
//   - in the dev server they show, because that is where tabs get built;
//   - in the installed app they are hidden;
//   - Settings → Developer → "Show sample tabs" overrides either, on this device.
//
// The list of tabs is put together once, when the app loads, so a change takes
// effect at the next reload.

/** `import.meta.env.DEV` unless the person has chosen. `isDev` is passed in so this can be tested. */
export function areSampleTabsShownBlock(isDev: boolean = import.meta.env.DEV): boolean {
  const chosen = getStorageItem(STORAGE_KEYS.sampleTabsShown)
  if (chosen === 'on') return true
  if (chosen === 'off') return false
  return isDev
}

export function setSampleTabsShownBlock(shown: boolean): void {
  setStorageItem(STORAGE_KEYS.sampleTabsShown, shown ? 'on' : 'off')
}
