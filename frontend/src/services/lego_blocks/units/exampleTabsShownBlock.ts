import { STORAGE_KEYS, getStorageItem, setStorageItem } from '@/services/lego_blocks/units/storageKeyBlock'

// Which example tabs (personal_extension/example-tabs) are on this device's side rail: the ones
// the person pressed Try it on, in Settings ▸ Your tabs ▸ Example tabs. None, until then, on every
// build, the dev server included.
//
// The list of tabs is put together once, when the app loads, so a change takes effect at the next
// reload (the gallery reloads the app itself).

/** The ids of the examples shown. Anything unreadable is none. */
export function shownExampleTabsBlock(): string[] {
  try {
    const ids: unknown = JSON.parse(getStorageItem(STORAGE_KEYS.exampleTabsShown) ?? '[]')
    return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : []
  } catch {
    return []
  }
}

export function setExampleTabShownBlock(id: string, shown: boolean): void {
  const others = shownExampleTabsBlock().filter(other => other !== id)
  setStorageItem(STORAGE_KEYS.exampleTabsShown, JSON.stringify(shown ? [...others, id] : others))
}
