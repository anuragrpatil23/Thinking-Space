import { createDiskVaultBlock, noteText, resetVaultCacheBlock } from './helpers/syncVaultBlock'
import { chmod, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { deleteDb, getNodeByPath, getVaultFileIndexPaths } from '@/services/lego_blocks/integrations/dbBlock'
import { smartSync } from '@/services/orchestrators/vaultSyncOrch'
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
