// Sync runs on every window focus and usually writes nothing. Search must then
// keep the corpus it built (three whole-table reads), and must still drop it
// when anything it was built from changed, whoever changed it.

import 'fake-indexeddb/auto'
// Loaded with the file, where no time limit applies; the imports inside the tests then return at once.
import '@/services/orchestrators/vaultSearchOrch'
import '@/services/orchestrators/vaultSyncOrch'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { VaultEntry, VaultFS } from '@/services/lego_blocks/integrations/fsBlock'

const fullText = vi.hoisted(() => ({ reset: vi.fn() }))
vi.mock('@/services/orchestrators/fullTextIndexOrch', () => ({
  resetFullTextReaderOrch: fullText.reset,
  lookupFullTextOrch: async () => undefined,
}))
vi.mock('@/services/lego_blocks/integrations/dbBlock', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/lego_blocks/integrations/dbBlock')>()
  return { ...actual, getNodeSearchSummaries: vi.fn(actual.getNodeSearchSummaries) }
})

beforeEach(async () => {
  vi.resetModules()
  fullText.reset.mockClear()
  const fakeIdb = await import('fake-indexeddb')
  globalThis.indexedDB = new fakeIdb.IDBFactory()
  globalThis.IDBKeyRange = fakeIdb.IDBKeyRange as any
  const stored = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => stored.get(k) ?? null,
    setItem: (k: string, v: string) => { stored.set(k, v) },
    removeItem: (k: string) => { stored.delete(k) },
  })
})

afterEach(async () => {
  const { deleteDb } = await import('@/services/lego_blocks/integrations/dbBlock')
  await deleteDb()
  vi.unstubAllGlobals()
})

async function load() {
  const db = await import('@/services/lego_blocks/integrations/dbBlock')
  const search = await import('@/services/orchestrators/vaultSearchOrch')
  const { notifyVaultIndexChangedBlock: syncEnded } = await import('@/services/lego_blocks/units/vaultIndexChangedBlock')
  const builds = () => vi.mocked(db.getNodeSearchSummaries).mock.calls.length
  const find = async (query: string) => (await search.searchVaultOrch(query)).hits.map(h => h.path)
  vi.mocked(db.getNodeSearchSummaries).mockClear()
  return { db, search, syncEnded, builds, find }
}

const file = (path: string, mtime = 100) => ({ path, mtime, size: 10 })

describe('the search corpus across syncs', () => {
  it('is kept when nothing was written, while open searches and full text still refresh', async () => {
    const { db, search, syncEnded, builds, find } = await load()
    await db.replaceVaultFileIndex([file('apple.md')])
    expect(await find('apple')).toEqual(['apple.md'])

    const stale = vi.fn()
    search.onVaultSearchStaleOrch(stale)
    await db.replaceVaultFileIndex([file('apple.md')])
    await db.replaceVaultAssetIndex([])
    syncEnded()

    expect(await find('apple')).toEqual(['apple.md'])
    expect(builds()).toBe(1)
    expect(stale).toHaveBeenCalledTimes(1)
    expect(fullText.reset).toHaveBeenCalledTimes(1)
  })

  it('is rebuilt after a write to any table it was built from', async () => {
    const { db, syncEnded, builds, find } = await load()
    await db.replaceVaultFileIndex([file('apple.md')])
    expect(await find('pear')).toEqual([])

    await db.replaceVaultFileIndex([file('apple.md'), file('pear.md')])
    syncEnded()
    expect(await find('pear')).toEqual(['pear.md'])

    await db.replaceVaultAssetIndex([file('plum.pdf')])
    syncEnded()
    expect(await find('plum')).toEqual(['plum.pdf'])

    await db.upsertNode({
      uuid: 'u1', key: 'apple', title: 'Quince', type: 'thought', level: 5, status: 'active',
      filePath: 'apple.md', tags: [], searchText: 'quince', createdAt: '', updatedAt: '',
    } as any)
    syncEnded()
    expect(await find('quince')).toEqual(['apple.md'])

    await db.bulkDeleteNodesByPaths(['apple.md'])
    await db.replaceVaultFileIndex([file('pear.md')])
    syncEnded()
    expect(await find('apple')).toEqual([])
    expect(builds()).toBe(5)
  })

  it('is rebuilt after another window wrote, even when this sync wrote nothing', async () => {
    const { db, syncEnded, builds, find } = await load()
    await db.replaceVaultFileIndex([file('apple.md')])
    await find('apple')

    // What Dexie in the other window sends when its write commits.
    const heard = new Promise<void>(resolve => {
      const stop = db.onCacheTablesWrittenBlock(['files'], () => { stop(); resolve() })
    })
    const other = new BroadcastChannel('x-storagemutated-1')
    other.postMessage({ 'idb://ThinkingSpaceDB/files/': {} })
    await heard
    other.close()

    syncEnded()
    await find('apple')
    expect(builds()).toBe(2)
  })

  it('ignores writes to tables it does not read', async () => {
    const { db, syncEnded, builds, find } = await load()
    await db.replaceVaultFileIndex([file('apple.md')])
    await find('apple')
    await db.replaceLinksForFile('apple.md', [
      { sourceFilePath: 'apple.md', targetFilePath: 'pear.md', linkType: 'wikilink', rawText: '[[pear]]' } as any,
    ])
    syncEnded()
    await find('apple')
    expect(builds()).toBe(1)
  })
})

describe('real syncs', () => {
  it('keeps the corpus when the vault is unchanged and finds a new plain file when it is not', async () => {
    const { builds, find } = await load()
    const { smartSync } = await import('@/services/orchestrators/vaultSyncOrch')
    const old = Date.now() / 1000 - 10_000
    const files = new Map<string, { text: string; mtime: number }>([
      ['apple.md', { text: '---\nuuid: u1\nkey: apple\ntitle: Apple\ntype: thought\n---\nbody', mtime: old }],
    ])
    const fs = {
      read: async (p: string) => files.get(p)!.text,
      walkVault: async (): Promise<VaultEntry[]> =>
        [...files].map(([path, f]) => ({ path, size: f.text.length, mtime: f.mtime, ctime: f.mtime })),
    } as unknown as VaultFS

    await smartSync(fs)
    expect(await find('apple')).toEqual(['apple.md'])
    await smartSync(fs)
    expect(await find('apple')).toEqual(['apple.md'])
    expect(builds()).toBe(1)

    // No frontmatter and an old date: it reaches the file index and nothing else.
    files.set('pear.md', { text: 'just text', mtime: old })
    const result = await smartSync(fs)
    expect(result.parsedNodes).toBe(0)
    expect(await find('pear')).toEqual(['pear.md'])
    expect(builds()).toBe(2)
  })
})
