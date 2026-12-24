import { createDiskVaultBlock, noteText, resetVaultCacheBlock } from './helpers/syncVaultBlock'
import { chmod, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { deleteDb, getAllLinks, getNodeByPath, getVaultAssetIndexRecords, getVaultFileIndexPaths } from '@/services/lego_blocks/integrations/dbBlock'
import { fullSync, smartSync } from '@/services/orchestrators/vaultSyncOrch'
import { walkVaultBlock } from '../electron/src/lego_blocks/vaultWalkBlock'

// A folder that cannot be read for a moment (iCloud has yet to bring it) is not a folder whose notes were deleted.

beforeEach(resetVaultCacheBlock)
afterEach(deleteDb)

/** The walk passes over `folder` as the real ones do, and its list fails. */
function hide(vault: ReturnType<typeof createDiskVaultBlock>, folder: string) {
  const { walkVault, list } = vault.fs
  vault.fs.walkVault = async (extensions) => (await walkVault.call(vault.fs, extensions)).filter(entry => !entry.path.startsWith(`${folder}/`))
  vault.fs.list = async (path) => {
    if (path === folder) throw new Error('Resource deadlock avoided')
    return list.call(vault.fs, path)
  }
  return () => { Object.assign(vault.fs, { walkVault, list }) }
}

it('its notes stay in the lists, and one deleted elsewhere goes', async () => {
  const vault = createDiskVaultBlock({
    'Projects/a.md': noteText({ uuid: 'a' }),
    'Projects/Garden/b.md': noteText({ uuid: 'b' }),
    'Books/c.md': noteText({ uuid: 'c' }),
    'top.md': noteText({ uuid: 'top' }),
  })
  await smartSync(vault.fs)
  const show = hide(vault, 'Projects')
  vault.remove('Books/c.md')
  await smartSync(vault.fs)
  expect((await getNodeByPath('Projects/a.md'))?.uuid).toBe('a')
  expect([...await getVaultFileIndexPaths()].sort()).toEqual(['Projects/Garden/b.md', 'Projects/a.md', 'top.md'])
  expect(await getNodeByPath('Books/c.md')).toBeFalsy()

  // Read again, what happened there meanwhile is seen
  show()
  vault.remove('Projects/a.md')
  await smartSync(vault.fs)
  expect(await getNodeByPath('Projects/a.md')).toBeFalsy()
  expect((await getNodeByPath('Projects/Garden/b.md'))?.uuid).toBe('b')
})

it('a full rebuild keeps them too, with their links, and the names of files that are not notes stay', async () => {
  const vault = createDiskVaultBlock({
    'Projects/a.md': noteText({ uuid: 'a', body: 'See [[top]]' }),
    'Projects/plan.pdf': 'pdf',
    'Books/old.pdf': 'pdf',
    'top.md': noteText({ uuid: 'top', body: 'See [[a]]' }),
  })
  const assets = async () => (await getVaultAssetIndexRecords()).map(record => record.path).sort()
  const links = async () => (await getAllLinks()).map(link => `${link.sourceFilePath}>${link.targetFilePath}`).sort()
  await smartSync(vault.fs)
  await vi.waitFor(async () => expect(await assets()).toEqual(['Books/old.pdf', 'Projects/plan.pdf']))
  const before = await links()
  expect(before).toHaveLength(2)

  hide(vault, 'Projects')
  vault.remove('Books/old.pdf')
  await fullSync(vault.fs)
  expect((await getNodeByPath('Projects/a.md'))?.uuid).toBe('a')
  expect(await links()).toEqual(before)
  expect([...await getVaultFileIndexPaths()].sort()).toEqual(['Projects/a.md', 'top.md'])
  await vi.waitFor(async () => expect(await assets()).toEqual(['Projects/plan.pdf']))
})

it('a full rebuild that cannot reach the vault leaves every note in the lists', async () => {
  const vault = createDiskVaultBlock({ 'top.md': noteText({ uuid: 'top' }) })
  await smartSync(vault.fs)
  vault.fs.walkVault = async () => { throw new Error('The folder cannot be reached') }
  await expect(fullSync(vault.fs)).rejects.toThrow('cannot be reached')
  expect((await getNodeByPath('top.md'))?.uuid).toBe('top')
})

it('the real walk does pass over such a folder in silence', async () => {
  const root = await mkdtemp(join(tmpdir(), 'unread-'))
  try {
    await mkdir(join(root, 'shut'))
    await writeFile(join(root, 'shut/a.md'), 'a')
    await writeFile(join(root, 'top.md'), 'top')
    await chmod(join(root, 'shut'), 0)
    expect((await walkVaultBlock(root, ['.md'])).map(entry => entry.path)).toEqual(['top.md'])
  } finally {
    await chmod(join(root, 'shut'), 0o700)
    await rm(root, { recursive: true })
  }
})
