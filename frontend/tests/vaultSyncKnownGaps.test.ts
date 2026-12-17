import { resetVaultCacheBlock, createDiskVaultBlock, noteText } from './helpers/syncVaultBlock'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { deleteDb, getAllLinks, getNodeByPath } from '@/services/lego_blocks/integrations/dbBlock'
import {
  getLastSyncTimestamp,
  setLastSyncTimestamp,
  smartSync,
  syncSingleFile,
} from '@/services/orchestrators/vaultSyncOrch'

// Whole-vault sync: what a later sync must still notice.

beforeEach(resetVaultCacheBlock)
afterEach(async () => {
  vi.restoreAllMocks()
  await deleteDb()
})

describe('incremental sync', () => {
  it('replaces a changed note\'s links instead of adding to them', async () => {
    const vault = createDiskVaultBlock({
      'a.md': noteText({ uuid: 'a', body: 'See [[b]]', updated: 1 }),
      'b.md': noteText({ uuid: 'b' }),
      'c.md': noteText({ uuid: 'c' }),
    })
    await smartSync(vault.fs)

    vault.put('a.md', noteText({ uuid: 'a', body: 'See [[c]]', updated: 2 }))
    await smartSync(vault.fs)
    expect((await getAllLinks()).map(l => l.targetFilePath)).toEqual(['c.md'])

    vault.put('a.md', noteText({ uuid: 'a', body: 'No links left', updated: 3 }))
    await smartSync(vault.fs)
    expect(await getAllLinks()).toEqual([])
  })

  it('reads a file again after a sync that could not read it', async () => {
    const vault = createDiskVaultBlock({ 'a.md': noteText({ uuid: 'a', title: 'Old', updated: 1 }) })
    await smartSync(vault.fs)

    vault.put('a.md', noteText({ uuid: 'a', title: 'New', updated: 2 }))
    vault.failReads.add('a.md')
    expect((await smartSync(vault.fs)).errors).toHaveLength(1)

    vault.failReads.clear()
    expect((await smartSync(vault.fs)).errors).toHaveLength(0)
    expect((await getNodeByPath('a.md'))?.title).toBe('New')
  })

  it('finds a file that changed while the previous sync was running', async () => {
    const vault = createDiskVaultBlock({ 'a.md': noteText({ uuid: 'a', title: 'Old', updated: 1 }) })
    let now = vault.now()
    vi.spyOn(Date, 'now').mockImplementation(() => now * 1000)
    await smartSync(vault.fs)
    now += 100

    // The walk has already listed a.md when it changes; the sync ends 10 s later.
    vault.afterWalk = () => {
      vault.afterWalk = null
      vault.put('a.md', noteText({ uuid: 'a', title: 'New', updated: 2 }), now + 1)
      now += 10
    }
    await smartSync(vault.fs)
    now += 100
    await smartSync(vault.fs)
    expect((await getNodeByPath('a.md'))?.title).toBe('New')
  })

  it('sets the last-sync time to when the sync began', async () => {
    const vault = createDiskVaultBlock({ 'a.md': noteText({ uuid: 'a' }) })
    let now = 5000
    vi.spyOn(Date, 'now').mockImplementation(() => now * 1000)
    vault.afterWalk = () => { now += 30 }
    await smartSync(vault.fs)
    expect(getLastSyncTimestamp()).toBe(5000)
  })
})

describe('syncSingleFile', () => {
  it('does not mark a file as seen when it could not read it', async () => {
    const vault = createDiskVaultBlock({ 'a.md': noteText({ uuid: 'a', title: 'Old', updated: 1 }) })
    await smartSync(vault.fs)
    setLastSyncTimestamp(1)

    vault.put('a.md', noteText({ uuid: 'a', title: 'New', updated: 2 }))
    vault.failReads.add('a.md')
    expect(await syncSingleFile('a.md', vault.fs)).toBe(false)
    await new Promise(resolve => setTimeout(resolve, 20))
    vault.failReads.clear()
    await smartSync(vault.fs)
    expect((await getNodeByPath('a.md'))?.title).toBe('New')
  })
})
