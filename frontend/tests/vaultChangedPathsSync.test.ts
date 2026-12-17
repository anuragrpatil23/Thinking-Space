import { createDiskVaultBlock, noteText, resetVaultCacheBlock } from './helpers/syncVaultBlock'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setCapabilityFeatureFlag } from '@/services/lego_blocks/integrations/capabilityFeatureFlagsBlock'
import {
  deleteDb,
  getAllLinks,
  getAllNodes,
  getNodeByPath,
  getVaultAssetIndexRecords,
  getVaultFileIndexRecords,
} from '@/services/lego_blocks/integrations/dbBlock'
import { getCachedFilePathsArray } from '@/services/lego_blocks/integrations/vaultNoteIndexerBlock'
import { onVaultIndexChangedBlock } from '@/services/lego_blocks/units/vaultIndexChangedBlock'
import { addSyncExcludedPathPrefix } from '@/services/lego_blocks/units/vaultSyncExclusionsBlock'
import {
  MAX_CHANGED_PATHS,
  syncChangedPaths,
  type VaultPathChange,
} from '@/services/orchestrators/vaultChangedPathsSyncOrch'
import {
  getLastSyncTimestamp,
  isVaultIndexTrusted,
  setLastSyncTimestamp,
  smartSync,
} from '@/services/orchestrators/vaultSyncOrch'

// The debug panel needs a window; a key conflict is reported there.
vi.mock('@/services/lego_blocks/units/debugLogBlock', async original => ({
  ...await original<object>(),
  logError: () => undefined,
}))

type Vault = ReturnType<typeof createDiskVaultBlock>

beforeEach(resetVaultCacheBlock)
afterEach(async () => {
  vi.restoreAllMocks()
  await deleteDb()
})

const startVault = () => createDiskVaultBlock({
  'home.md': noteText({ uuid: 'home', title: 'Home', body: 'See [[a]] and [[b]]' }),
  'notes/a.md': noteText({ uuid: 'a', title: 'A', body: 'Goes to [[b]]' }),
  'notes/b.md': noteText({ uuid: 'b', title: 'B' }),
  'notes/plain.md': 'No frontmatter',
  'notes/paper.pdf': 'pdf',
})

/** The first sync, its fire-and-forget asset write, and clean counters. */
async function firstSync(vault: Vault): Promise<void> {
  await smartSync(vault.fs)
  await vi.waitFor(async () => expect((await getVaultAssetIndexRecords()).length).toBeGreaterThan(0))
  setLastSyncTimestamp(vault.now() - 1)
  vault.resetCalls()
}

const byJson = (a: unknown, b: unknown) => JSON.stringify(a).localeCompare(JSON.stringify(b))

async function cacheContents() {
  const withoutId = <T extends { id?: number }>(rows: T[]) => rows.map(({ id: _id, ...rest }) => rest).sort(byJson)
  return {
    nodes: withoutId(await getAllNodes()),
    links: withoutId(await getAllLinks()),
    files: (await getVaultFileIndexRecords()).sort(byJson),
    assets: (await getVaultAssetIndexRecords()).sort(byJson),
    paths: [...getCachedFilePathsArray() ?? []].sort(),
  }
}

const cases: Array<{ name: string; change: (vault: Vault) => VaultPathChange[] }> = [
  {
    name: 'an edit',
    change: vault => {
      vault.put('notes/a.md', noteText({ uuid: 'a', title: 'A again', body: 'Now [[home]]', updated: 2 }))
      return [{ kind: 'change', path: 'notes/a.md' }]
    },
  },
  {
    name: 'a new note, and one that now links to it',
    change: vault => {
      vault.put('notes/c.md', noteText({ uuid: 'c', title: 'C' }))
      vault.put('home.md', noteText({ uuid: 'home', title: 'Home', body: '[[c]]', updated: 2 }))
      return [{ kind: 'add', path: 'notes/c.md' }, { kind: 'change', path: 'home.md' }]
    },
  },
  {
    name: 'a delete',
    change: vault => {
      vault.remove('notes/b.md')
      return [{ kind: 'unlink', path: 'notes/b.md' }]
    },
  },
  {
    name: 'a rename',
    change: vault => {
      vault.move('notes/b.md', 'notes/renamed.md')
      return [{ kind: 'unlink', path: 'notes/b.md' }, { kind: 'add', path: 'notes/renamed.md' }]
    },
  },
  {
    name: 'a file without frontmatter, changed',
    change: vault => {
      vault.put('notes/plain.md', 'Still no frontmatter, but longer')
      return [{ kind: 'change', path: 'notes/plain.md' }]
    },
  },
  {
    name: 'a non-markdown file added and one removed',
    change: vault => {
      vault.put('notes/photo.PNG', 'png')
      vault.remove('notes/paper.pdf')
      return [{ kind: 'add', path: 'notes/photo.PNG' }, { kind: 'unlink', path: 'notes/paper.pdf' }]
    },
  },
  {
    name: 'a burst of everything',
    change: vault => {
      const changes: VaultPathChange[] = []
      for (let i = 0; i < 40; i++) {
        vault.put(`notes/n${i}.md`, noteText({ uuid: `n${i}`, body: `[[n${i + 1}]] [[a]]` }))
        changes.push({ kind: 'add', path: `notes/n${i}.md` })
      }
      vault.remove('notes/n7.md')
      vault.move('notes/a.md', 'a.md')
      vault.put('home.md', noteText({ uuid: 'home', title: 'Home 2', updated: 3 }))
      return [
        ...changes,
        { kind: 'unlink', path: 'notes/a.md' },
        { kind: 'add', path: 'a.md' },
        { kind: 'change', path: 'home.md' },
      ]
    },
  },
]

describe('syncChangedPaths', () => {
  it.each(cases)('leaves the cache as an incremental sync does, without a walk: $name', async ({ change }) => {
    // Both runs see the same times, so every record can be compared whole.
    const clock = Date.now()
    vi.spyOn(Date, 'now').mockReturnValue(clock)

    setCapabilityFeatureFlag('hybrid_sync_reconciliation_enabled', true)
    const first = startVault()
    await firstSync(first)
    change(first)
    await smartSync(first.fs)
    await vi.waitFor(async () => {
      const onDisk = [...first.files.keys()].filter(path => !path.endsWith('.md'))
      expect((await getVaultAssetIndexRecords()).map(r => r.path).sort()).toEqual(onDisk.sort())
    })
    const expected = await cacheContents()
    await deleteDb()
    resetVaultCacheBlock()

    setCapabilityFeatureFlag('hybrid_sync_reconciliation_enabled', true)
    const second = startVault()
    await firstSync(second)
    const before = getLastSyncTimestamp()
    const outcome = await syncChangedPaths(change(second), second.fs)
    expect(outcome).toEqual({ status: 'synced', changedSomething: true })
    expect(second.calls.walk).toBe(0)
    expect(await cacheContents()).toEqual(expected)
    expect(getLastSyncTimestamp()).toBe(before)
    expect(isVaultIndexTrusted()).toBe(true)

    // And the next whole sync finds nothing left to do.
    expect(await smartSync(second.fs)).toMatchObject({ parsedNodes: 0, deletedNodes: 0, errors: [] })
  })

  it('keeps a renamed note when moves are not matched by uuid', async () => {
    const vault = startVault()
    await firstSync(vault)
    vault.move('notes/b.md', 'notes/renamed.md')
    await syncChangedPaths([{ kind: 'unlink', path: 'notes/b.md' }, { kind: 'add', path: 'notes/renamed.md' }], vault.fs)
    expect(await getNodeByPath('notes/b.md')).toBeUndefined()
    expect((await getNodeByPath('notes/renamed.md'))?.uuid).toBe('b')
  })

  it('reads an edit that left updated_at as it was', async () => {
    const vault = startVault()
    await firstSync(vault)
    vault.put('notes/a.md', noteText({ uuid: 'a', title: 'Edited elsewhere' }))
    await syncChangedPaths([{ kind: 'change', path: 'notes/a.md' }], vault.fs)
    expect((await getNodeByPath('notes/a.md'))?.title).toBe('Edited elsewhere')
  })

  it('goes by the disk, not by the event', async () => {
    const vault = startVault()
    await firstSync(vault)
    vault.remove('notes/b.md')
    await syncChangedPaths([
      { kind: 'change', path: 'notes/b.md' },
      { kind: 'unlink', path: 'notes/a.md' },
    ], vault.fs)
    expect(await getNodeByPath('notes/b.md')).toBeUndefined()
    expect(await getNodeByPath('notes/a.md')).toBeDefined()
  })

  it('treats a change of case only as a move', async () => {
    const vault = startVault()
    await firstSync(vault)
    vault.move('notes/b.md', 'notes/B.md')
    const exists = vault.fs.exists
    vault.fs.exists = async path => path.toLowerCase() === 'notes/b.md' || exists(path)
    await syncChangedPaths([{ kind: 'unlink', path: 'notes/b.md' }, { kind: 'add', path: 'notes/B.md' }], vault.fs)
    expect((await getVaultFileIndexRecords()).map(r => r.path)).not.toContain('notes/b.md')
    expect((await getNodeByPath('notes/B.md'))?.uuid).toBe('b')
  })

  it('does nothing for paths a walk would skip', async () => {
    const vault = startVault()
    addSyncExcludedPathPrefix('execution')
    await firstSync(vault)
    const signalled = vi.fn()
    const stop = onVaultIndexChangedBlock(signalled)
    const paths = ['execution/fills.md', '.claude/notes.md', 'notes/.hidden.md', 'node_modules/x/readme.md', 'notes/data.jsonl']
    for (const path of paths) vault.put(path, noteText({ uuid: path }))
    const outcome = await syncChangedPaths([
      ...paths.map(path => ({ kind: 'add' as const, path })),
      { kind: 'addDir', path: 'execution/2026' },
      { kind: 'unlinkDir', path: '' },
    ], vault.fs)
    stop()
    expect(outcome).toEqual({ status: 'synced', changedSomething: false })
    expect(vault.calls).toEqual({ walk: 0, read: [], write: [] })
    expect(signalled).not.toHaveBeenCalled()
    expect((await getVaultFileIndexRecords()).some(r => paths.includes(r.path))).toBe(false)
  })

  it('lists a note over the size limit but does not read it', async () => {
    const vault = startVault()
    await firstSync(vault)
    vault.put('notes/big.md', noteText({ uuid: 'big', body: 'x'.repeat(5000) }))
    await syncChangedPaths([{ kind: 'add', path: 'notes/big.md' }], vault.fs, { maxFileSizeBytes: 1000 })
    expect(vault.calls.read).toEqual([])
    expect((await getVaultFileIndexRecords()).map(r => r.path)).toContain('notes/big.md')
    expect(await getNodeByPath('notes/big.md')).toBeUndefined()
  })

  it('tells open searches once, and only when something changed', async () => {
    const vault = startVault()
    await firstSync(vault)
    const signalled = vi.fn()
    const stop = onVaultIndexChangedBlock(signalled)
    await syncChangedPaths([{ kind: 'change', path: 'notes/a.md' }], vault.fs)
    expect(signalled).not.toHaveBeenCalled()
    expect(vault.calls.read).toEqual([])
    vault.put('notes/a.md', noteText({ uuid: 'a', updated: 2 }))
    await syncChangedPaths([{ kind: 'change', path: 'notes/a.md' }], vault.fs)
    expect(signalled).toHaveBeenCalledTimes(1)
    stop()
  })

  it.each<{ name: string; changes: VaultPathChange[] }>([
    { name: 'a new folder', changes: [{ kind: 'addDir', path: 'fresh' }] },
    { name: 'a removed folder', changes: [{ kind: 'unlinkDir', path: 'notes' }] },
    { name: 'a file in a folder the index does not know', changes: [{ kind: 'add', path: 'linked/x.md' }] },
    {
      name: 'a very large burst',
      changes: Array.from({ length: MAX_CHANGED_PATHS + 1 }, (_, i) => ({ kind: 'add' as const, path: `notes/x${i}.md` })),
    },
  ])('asks for a whole-vault sync: $name', async ({ changes }) => {
    const vault = startVault()
    await firstSync(vault)
    vault.put('linked/x.md', noteText({ uuid: 'x' }))
    expect((await syncChangedPaths(changes, vault.fs)).status).toBe('needs-vault-sync')
  })

  it('asks for a whole-vault sync when there has been none', async () => {
    const vault = startVault()
    expect((await syncChangedPaths([{ kind: 'change', path: 'home.md' }], vault.fs)).status).toBe('needs-vault-sync')
  })

  it('leaves a file it could not read for the next whole-vault sync', async () => {
    const vault = startVault()
    await firstSync(vault)
    vault.put('notes/a.md', noteText({ uuid: 'a', title: 'New', updated: 2 }))
    vault.put('notes/b.md', noteText({ uuid: 'b', title: 'New too', updated: 2 }))
    vault.failReads.add('notes/a.md')
    const changes: VaultPathChange[] = [{ kind: 'change', path: 'notes/a.md' }, { kind: 'change', path: 'notes/b.md' }]
    expect((await syncChangedPaths(changes, vault.fs)).status).toBe('needs-vault-sync')
    expect((await getNodeByPath('notes/b.md'))?.title).toBe('New too')

    vault.failReads.clear()
    await smartSync(vault.fs)
    expect((await getNodeByPath('notes/a.md'))?.title).toBe('New')
  })

  it('does not walk the vault over a key that belongs to another note', async () => {
    const vault = startVault()
    await firstSync(vault)
    vault.put('notes/copy.md', noteText({ uuid: 'copy', key: 'a' }))
    expect((await syncChangedPaths([{ kind: 'add', path: 'notes/copy.md' }], vault.fs)).status).toBe('synced')
    expect(await getNodeByPath('notes/copy.md')).toBeUndefined()

    // Once the other note gives the key up, the next whole sync takes this one.
    vault.put('notes/a.md', noteText({ uuid: 'a', key: 'a-renamed', updated: 2 }))
    await syncChangedPaths([{ kind: 'change', path: 'notes/a.md' }], vault.fs)
    await smartSync(vault.fs)
    expect(await getNodeByPath('notes/copy.md')).toBeDefined()
  })

  it('does not hide a file nobody processed from the next whole-vault sync', async () => {
    const vault = startVault()
    await firstSync(vault)
    vault.put('notes/b.md', noteText({ uuid: 'b', title: 'Missed by the watcher', updated: 2 }))
    vault.put('notes/a.md', noteText({ uuid: 'a', title: 'Seen', updated: 2 }))
    await syncChangedPaths([{ kind: 'change', path: 'notes/a.md' }], vault.fs)
    await smartSync(vault.fs)
    expect((await getNodeByPath('notes/b.md'))?.title).toBe('Missed by the watcher')
  })

  it('waits for a whole-vault sync whose walk is older than the change', async () => {
    const vault = startVault()
    await firstSync(vault)
    let release = () => {}
    vault.afterWalk = () => new Promise<void>(resolve => { release = resolve })
    const sync = smartSync(vault.fs)
    await vi.waitFor(() => expect(vault.calls.walk).toBe(1))

    vault.put('notes/c.md', noteText({ uuid: 'c' }))
    const update = syncChangedPaths([{ kind: 'add', path: 'notes/c.md' }], vault.fs)
    release()
    await sync
    await update
    expect(await getNodeByPath('notes/c.md')).toBeDefined()
    expect((await getVaultFileIndexRecords()).map(r => r.path)).toContain('notes/c.md')
  })
})
