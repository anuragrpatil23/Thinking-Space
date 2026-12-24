import { keptFileBlock } from '@/services/lego_blocks/integrations/keptFileBlock'
import {
  STORAGE_KEYS,
  getJsonStorageItem,
  setJsonStorageItem,
} from '@/services/lego_blocks/units/storageKeyBlock'
import {
  buildWebSitePartitionBlock,
  domainLabelWebSiteBlock,
  generateWebSiteGroupIdBlock,
  generateWebSiteIdBlock,
  normalizeWebSitePreferencesBlock,
  type WebSiteBlock,
  type WebSiteGroupBlock,
  type WebSitePreferencesBlock,
} from '@/services/lego_blocks/units/webSiteBlock'

// ---------------------------------------------------------------------------
// Vault persistence — .thinking-space/preferences/web-sites.json
// ---------------------------------------------------------------------------

const WEB_FILE = '.thinking-space/preferences/web-sites.json'
const file = keptFileBlock(WEB_FILE, normalizeWebSitePreferencesBlock)

/** Empty when it cannot be read: only for what does not say so to a person (`useWebSitesBlock` does). */
export async function readWebSitePreferencesOrch(): Promise<WebSitePreferencesBlock> {
  return readWebSitesOrThrowOrch().catch(() => normalizeWebSitePreferencesBlock(null))
}

/** What this device kept before the sites had a file. */
const kept = (): WebSitePreferencesBlock => normalizeWebSitePreferencesBlock(getJsonStorageItem<unknown>(STORAGE_KEYS.webSites, null))

/** Throws when the file is there and cannot be read. */
export async function readWebSitesOrThrowOrch(): Promise<WebSitePreferencesBlock> {
  const saved = await file.load()
  if (saved) return saved
  if (getJsonStorageItem<unknown>(STORAGE_KEYS.webSites, null) === null) return kept()
  // The move into the file; one that fails is tried again by the next read.
  return changePrefsOrch(prefs => prefs).catch(kept)
}

/** Changes the file as it is now. The first change takes over what this device kept before. */
async function changePrefsOrch<T>(change: (prefs: WebSitePreferencesBlock) => T): Promise<T> {
  let result!: T
  await file.change((now) => {
    const prefs = now ?? kept()
    result = change(prefs)
    return prefs
  })
  if (getJsonStorageItem<unknown>(STORAGE_KEYS.webSites, null) !== null) setJsonStorageItem(STORAGE_KEYS.webSites, null)
  for (const listener of [...listeners]) listener()
  return result
}

const listeners = new Set<() => void>()

/** Told after every change to the sites made in this window. */
export function onWebSitesChangedOrch(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export async function addWebSiteOrch(name: string, url: string, groupId: string | null): Promise<WebSiteBlock> {
  return changePrefsOrch(prefs => {
    const id = generateWebSiteIdBlock()
    const entry: WebSiteBlock = {
      id,
      name: name.trim() || domainLabelWebSiteBlock(url),
      url: url.trim(),
      partition: buildWebSitePartitionBlock(id),
      groupId,
    }
    prefs.bookmarks.push(entry)
    return entry
  })
}

export async function removeWebSiteOrch(id: string): Promise<void> {
  return changePrefsOrch(prefs => {
    prefs.bookmarks = prefs.bookmarks.filter(b => b.id !== id)
  })
}

export async function updateWebSiteOrch(id: string, patch: Partial<Pick<WebSiteBlock, 'name' | 'url' | 'groupId'>>): Promise<void> {
  return changePrefsOrch(prefs => {
    prefs.bookmarks = prefs.bookmarks.map(b => b.id === id ? { ...b, ...patch } : b)
  })
}

export async function addWebSiteGroupOrch(name: string, parentGroupId: string | null = null): Promise<WebSiteGroupBlock> {
  return changePrefsOrch(prefs => {
    const group: WebSiteGroupBlock = { id: generateWebSiteGroupIdBlock(), name: name.trim(), parentGroupId }
    prefs.groups.push(group)
    return group
  })
}

export async function removeWebSiteGroupOrch(groupId: string): Promise<void> {
  return changePrefsOrch(prefs => {
    // Cascade: collect group + all descendants
    const idsToRemove = new Set<string>()
    function collect(id: string) {
      idsToRemove.add(id)
      for (const g of prefs.groups) if (g.parentGroupId === id) collect(g.id)
    }
    collect(groupId)
    prefs.groups = prefs.groups.filter(g => !idsToRemove.has(g.id))
    prefs.bookmarks = prefs.bookmarks.map(b => b.groupId && idsToRemove.has(b.groupId) ? { ...b, groupId: null } : b)
  })
}

export async function updateWebSiteGroupOrch(groupId: string, name: string): Promise<void> {
  return changePrefsOrch(prefs => {
    prefs.groups = prefs.groups.map(g => g.id === groupId ? { ...g, name: name.trim() } : g)
  })
}
