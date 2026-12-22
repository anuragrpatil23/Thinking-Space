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

export const writeShownExampleTabsBlock = (ids: string[]): void => setStorageItem(STORAGE_KEYS.exampleTabsShown, JSON.stringify(ids))

export function setExampleTabShownBlock(id: string, shown: boolean): void {
  const others = shownExampleTabsBlock().filter(other => other !== id)
  writeShownExampleTabsBlock(shown ? [...others, id] : others)
}

// Someone new is told once, on Home, that there are examples to try. Only a first set-up asks for
// it, so nobody who already uses the app ever sees it.

export function askForExampleMentionBlock(): void {
  setStorageItem(STORAGE_KEYS.exampleTabsMention, 'waiting')
}

export const isExampleMentionWaitingBlock = (): boolean => getStorageItem(STORAGE_KEYS.exampleTabsMention) === 'waiting'

export function endExampleMentionBlock(): void {
  setStorageItem(STORAGE_KEYS.exampleTabsMention, 'done')
}
