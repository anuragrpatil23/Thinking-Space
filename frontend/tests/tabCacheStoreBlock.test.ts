// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  TAB_CACHE_ENTRY_LIMIT_BYTES_BLOCK,
  clearTabCacheBlock,
  forgetTabCacheMemoryBlock,
  readTabCacheBlock,
  tabCacheKeyBlock,
  trimTabCacheBlock,
  writeTabCacheBlock,
} from '@/services/lego_blocks/integrations/tabCacheStoreBlock'

describe('the personal tab cache', () => {
  beforeEach(async () => {
    localStorage.clear()
    await clearTabCacheBlock()
  })

  it('keeps an answer on the device, beyond this session', async () => {
    const key = tabCacheKeyBlock('books', 'records:Books')
    await writeTabCacheBlock(key, 'books', [{ title: 'Dune' }])
    forgetTabCacheMemoryBlock()
    expect((await readTabCacheBlock(key))?.value).toEqual([{ title: 'Dune' }])
  })

  it('never shares an entry between two vaults', () => {
    localStorage.setItem('ltm-vault-root', '/a')
    const a = tabCacheKeyBlock('books', 'records:Books')
    localStorage.setItem('ltm-vault-root', '/b')
    expect(tabCacheKeyBlock('books', 'records:Books')).not.toBe(a)
  })

  it('does not keep what is too big or cannot be stored, and drops the old copy', async () => {
    const key = tabCacheKeyBlock('books', 'derived:big')
    await writeTabCacheBlock(key, 'books', { ok: true })
    await writeTabCacheBlock(key, 'books', 'x'.repeat(TAB_CACHE_ENTRY_LIMIT_BYTES_BLOCK))
    expect(await readTabCacheBlock(key)).toBeNull()
    await writeTabCacheBlock(key, 'books', { run: () => 1, n: 1n })
    expect(await readTabCacheBlock(key)).toBeNull()
  })

  it('clears one tab without touching another', async () => {
    const a = tabCacheKeyBlock('books', 'x')
    const b = tabCacheKeyBlock('runs', 'x')
    await writeTabCacheBlock(a, 'books', 1)
    await writeTabCacheBlock(b, 'runs', 2)
    await clearTabCacheBlock('books')
    forgetTabCacheMemoryBlock()
    expect(await readTabCacheBlock(a)).toBeNull()
    expect((await readTabCacheBlock(b))?.value).toBe(2)
  })

  it('drops the entries used longest ago when the store is over its limit', async () => {
    const old = tabCacheKeyBlock('books', 'old')
    const recent = tabCacheKeyBlock('books', 'recent')
    await writeTabCacheBlock(old, 'books', 'a'.repeat(100))
    await new Promise(resolve => setTimeout(resolve, 5))
    await writeTabCacheBlock(recent, 'books', 'b'.repeat(100))
    await trimTabCacheBlock(300)
    forgetTabCacheMemoryBlock()
    expect(await readTabCacheBlock(old)).toBeNull()
    expect(await readTabCacheBlock(recent)).not.toBeNull()
  })

  it('finds out whether it is over its limit without loading a single kept value', async () => {
    for (const n of [1, 2, 3]) await writeTabCacheBlock(tabCacheKeyBlock('books', `list ${n}`), 'books', `${n}`.repeat(100))
    const loads = [
      vi.spyOn(IDBObjectStore.prototype, 'getAll'), vi.spyOn(IDBIndex.prototype, 'getAll'),
      vi.spyOn(IDBObjectStore.prototype, 'openCursor'), vi.spyOn(IDBIndex.prototype, 'openCursor'),
    ]
    await writeTabCacheBlock(tabCacheKeyBlock('books', 'list 4'), 'books', 'd'.repeat(100))
    for (const load of loads) { expect(load).not.toHaveBeenCalled(); load.mockRestore() }
  })
})
