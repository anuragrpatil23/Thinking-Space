import { STORAGE_KEYS, getStorageItem, setStorageItem } from '@/services/lego_blocks/units/storageKeyBlock'

// What the app needs of anything that syncs while its page is closed, and the switch that
// stops it. The switch is kept on this device: which computer does the fetching is a fact
// about the computer, not about the vault. Off, a tab still syncs while it is open.

export interface BackgroundSyncBlock {
  /** The tab's id: the switch is kept under it */
  id: string
  label: string
  /** Fetch what is due. Called whenever the app comes to the front; it decides itself when to check. */
  syncDue(): Promise<unknown>
  /** "Refresh everything" was chosen: what is due or failed, now. */
  refresh(): Promise<unknown>
}

/** The ids of what fetches only while it is open. */
export function readBackgroundSyncOffBlock(): string[] {
  try {
    const ids = JSON.parse(getStorageItem(STORAGE_KEYS.backgroundSyncOff) ?? '[]') as unknown
    return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : []
  } catch {
    return []
  }
}

export const isBackgroundSyncOnBlock = (id: string): boolean => !readBackgroundSyncOffBlock().includes(id)

export const writeBackgroundSyncOffBlock = (ids: string[]): void => setStorageItem(STORAGE_KEYS.backgroundSyncOff, JSON.stringify(ids))

export function setBackgroundSyncOnBlock(id: string, on: boolean): void {
  const others = readBackgroundSyncOffBlock().filter(x => x !== id)
  writeBackgroundSyncOffBlock(on ? others : [...others, id])
}

/** One way to get at a sync without loading its code: the id is known, the rest is fetched when wanted. */
export interface BackgroundSyncSourceBlock {
  id: string
  load(): Promise<BackgroundSyncBlock>
}

/**
 * Run `work` for each sync that is switched on, one after another. A sync whose code does not
 * load, or that throws, is reported and never stops the next.
 */
export async function eachBackgroundSyncBlock(
  sources: BackgroundSyncSourceBlock[],
  work: (sync: BackgroundSyncBlock) => Promise<unknown>,
  report: (id: string, error: unknown) => void,
): Promise<void> {
  for (const source of sources) {
    if (!isBackgroundSyncOnBlock(source.id)) continue
    try {
      await work(await source.load())
    } catch (error) {
      report(source.id, error)
    }
  }
}
