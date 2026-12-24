// Two files that give the same `key:` are both in the index. Which of them has the key, and that no file is written for it.
import { createDiskVaultBlock, noteText, resetVaultCacheBlock } from './helpers/syncVaultBlock'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { bulkUpsertNodes, deleteDb, getAllNodes, getChildren, getNodeByKey, getNodeByPath, searchNodes, type NodeRecord } from '@/services/lego_blocks/integrations/dbBlock'
import { isInBackupFolderBlock } from '@/services/lego_blocks/units/backupFolderBlock'
import { updateYamlNode } from '@/services/lego_blocks/integrations/yamlHierarchyBlock'
import { smartSync, syncSingleFile } from '@/services/orchestrators/vaultSyncOrch'

const told = vi.hoisted(() => vi.fn())
vi.mock('@/services/lego_blocks/units/debugLogBlock', async original => ({ ...await original<object>(), logError: told }))
const open = vi.hoisted(() => ({ fs: null as unknown }))
vi.mock('@/services/lego_blocks/integrations/fsBlock', async original => ({ ...await original<object>(), getVaultFS: () => open.fs }))

beforeEach(async () => { await resetVaultCacheBlock(); told.mockClear() })
afterEach(async () => { vi.restoreAllMocks(); await deleteDb() })

const text = (uuid: string, key: string, updated = 1) => noteText({ uuid, key, updated })
const vaultOf = (files: Record<string, string>) => {
  const vault = createDiskVaultBlock(files)
  open.fs = vault.fs
  return vault
}
const ownerOf = async (key: string) => (await getNodeByKey(key))?.filePath
const keysOf = async (...paths: string[]) => Promise.all(paths.map(async path => { const row = await getNodeByPath(path); return row && [row.key, row.takenKey] }))
const REAL = 'templates/day.md'
const COPY = 'archive/backups/day.md' // read before the real one
const LATER = 'z-backups/day.md'

describe('two files with one key', () => {
  it.each([['first', COPY], ['last', LATER]])('a backup read %s gives way, and nothing is said', async (_when, copy) => {
    const files = { [copy]: text('copy', 'day'), [REAL]: text('real', 'day') }
    const vault = vaultOf(files)
    expect((await smartSync(vault.fs)).errors).toEqual([])
    expect(await keysOf(REAL, copy)).toEqual([['day', undefined], [undefined, 'day']])
    expect((await searchNodes('copy')).map(node => node.filePath)).toEqual([copy])
    expect(told).not.toHaveBeenCalled()
    expect(Object.fromEntries(vault.files)).toEqual(files)
  })

  it('a backup that was alone gives the key up to the real note that comes later', async () => {
    const vault = vaultOf({ [COPY]: text('copy', 'day') })
    await smartSync(vault.fs)
    expect(await ownerOf('day')).toBe(COPY)
    vault.put(REAL, text('real', 'day'))
    await syncSingleFile(REAL, vault.fs)
    expect(await keysOf(REAL, COPY)).toEqual([['day', undefined], [undefined, 'day']])
  })

  it('a backup gets the key when it is read after the real note was deleted', async () => {
    const vault = vaultOf({ [COPY]: text('copy', 'day'), [REAL]: text('real', 'day') })
    await smartSync(vault.fs)
    vault.remove(REAL)
    vault.put(COPY, text('copy', 'day')) // touched, with the same words
    await smartSync(vault.fs)
    expect(await keysOf(COPY)).toEqual([['day', undefined]])
  })

  it('of two real notes the one that had the key keeps it, and it is said', async () => {
    const vault = vaultOf({ 'b.md': text('b', 'day') })
    await smartSync(vault.fs)
    vault.put('a.md', text('a', 'day'))
    expect((await smartSync(vault.fs)).errors).toMatchObject([{ path: 'a.md', keyConflict: true }])
    expect(await keysOf('b.md', 'a.md')).toEqual([['day', undefined], [undefined, 'day']])
    expect(told).toHaveBeenCalledTimes(1)
  })

  it('the other gets the key once its owner is deleted, or has another one', async () => {
    const vault = vaultOf({ 'a.md': text('a', 'day'), 'b.md': text('b', 'day'), 'c.md': text('c', 'day') })
    await smartSync(vault.fs)
    expect(await ownerOf('day')).toBe('a.md')
    vault.remove('a.md')
    await smartSync(vault.fs)
    expect(await keysOf('b.md', 'c.md')).toEqual([['day', undefined], [undefined, 'day']])
    vault.put('b.md', text('b', 'night', 2))
    expect((await smartSync(vault.fs)).errors).toEqual([])
    expect(await keysOf('b.md', 'c.md')).toEqual([['night', undefined], ['day', undefined]])
  })

  it('one that has no key now keeps it in its file when the app writes that file', async () => {
    const vault = vaultOf({ 'a.md': text('a', 'day'), 'b.md': text('b', 'day') })
    await smartSync(vault.fs)
    const updated = await updateYamlNode('b', { title: 'Evening' }, vault.fs as never)
    expect(updated).toMatchObject({ title: 'Evening', takenKey: 'day' })
    expect(vault.files.get('b.md')).toMatch(/^key: day$/m)
    expect(vault.files.get('b.md')).not.toMatch(/takenKey/)
  })

  it('an old copy has no place in the hierarchy, and is not written again when nothing changed', async () => {
    const note = (uuid: string, filePath: string) => ({ uuid, key: 'task', title: uuid, type: 'task', level: 0, parent: 'epic', filePath, tags: [] }) as unknown as Omit<NodeRecord, 'id'>
    await bulkUpsertNodes([note('real', 'a.md'), note('other', 'b.md'), note('copy', 'backups/a.md')])
    expect((await getChildren('epic')).map(node => node.uuid)).toEqual(['real'])
    expect((await getAllNodes()).map(node => node.uuid)).toEqual(['real'])
    expect(await getChildren(undefined as never)).toEqual([])
    expect(await bulkUpsertNodes([note('other', 'b.md')])).toMatchObject({ writtenCount: 0, conflicts: [{ filePath: 'b.md', conflictingFilePath: 'a.md' }] })
  })

  it('two notes can change keys with each other in one sync', async () => {
    const vault = vaultOf({ 'a.md': text('a', 'day'), 'b.md': text('b', 'night') })
    await smartSync(vault.fs)
    vault.put('a.md', text('a', 'night', 2)); vault.put('b.md', text('b', 'day', 2))
    expect((await smartSync(vault.fs)).errors).toEqual([])
    expect(await keysOf('a.md', 'b.md')).toEqual([['night', undefined], ['day', undefined]])
  })
})

it('a backup folder is known by its name', () => {
  expect(['backups/a.md', 'x/Backup 2026-12/a.md', 'x/templates_backup/y/a.md', '.back-ups/a.md'].filter(path => !isInBackupFolderBlock(path))).toEqual([])
  expect(['backup.md', 'x/backups.md', 'Feedback/a.md', 'Backupper/a.md', 'a.md'].filter(isInBackupFolderBlock)).toEqual([])
})
