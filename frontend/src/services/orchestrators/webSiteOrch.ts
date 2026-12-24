import { readIfThereBlock } from '@/services/lego_blocks/integrations/readIfThereBlock'
import { writeKeepingUnknownBlock } from '@/services/lego_blocks/integrations/writeKeepingUnknownBlock'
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
import { inTurnBlock } from '@/services/lego_blocks/units/tabWritesBlock'
import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'

// ---------------------------------------------------------------------------
// Vault persistence — .thinking-space/preferences/web-sites.json
// ---------------------------------------------------------------------------

const WEB_DIR = '.thinking-space/preferences'
const WEB_FILE = `${WEB_DIR}/web-sites.json`

async function ensureWebDirOrch(): Promise<void> {
  const fs = getVaultFS()
  try { await fs.mkdir('.thinking-space') } catch { /* exists */ }
  try { await fs.mkdir(WEB_DIR) } catch { /* exists */ }
}

/** Empty when it cannot be read: only for what does not say so to a person (`useWebSitesBlock` does). */
export async function readWebSitePreferencesOrch(): Promise<WebSitePreferencesBlock> {
  return readWebSitesOrThrowOrch().catch(() => normalizeWebSitePreferencesBlock(null))
}

/** Throws when the file is there and cannot be read: a change to nothing would replace every site in it. */
export async function readWebSitesOrThrowOrch(): Promise<WebSitePreferencesBlock> {
  const fs = getVaultFS()
  const raw = await readIfThereBlock(fs, WEB_FILE)
  if (raw !== null) return normalizeWebSitePreferencesBlock(JSON.parse(raw))
  // File missing — check localStorage for one-time migration.
  const legacy = getJsonStorageItem<unknown>(STORAGE_KEYS.webSites, null)
  if (legacy !== null) {
    const prefs = normalizeWebSitePreferencesBlock(legacy)
    try {
      await ensureWebDirOrch()
      await fs.write(WEB_FILE, JSON.stringify(prefs, null, 2))
      setJsonStorageItem(STORAGE_KEYS.webSites, null)
    } catch {
      // Migration write failed — return localStorage data anyway.
    }
    return prefs
  }
  return normalizeWebSitePreferencesBlock(null)
}

async function savePrefsOrch(prefs: WebSitePreferencesBlock): Promise<void> {
  const fs = getVaultFS()
  await ensureWebDirOrch()
  await writeKeepingUnknownBlock(fs, WEB_FILE, normalizeWebSitePreferencesBlock, prefs)
}

/** Reads the list, changes it and saves it, after every change before it: two at once each kept only its own. */
async function changePrefsOrch<T>(change: (prefs: WebSitePreferencesBlock) => T): Promise<T> {
  const changed = await inTurnBlock(WEB_FILE, async () => {
    const prefs = await readWebSitesOrThrowOrch()
    const result = change(prefs)
    await savePrefsOrch(prefs)
    return result
  })
  for (const listener of [...listeners]) listener()
  return changed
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
