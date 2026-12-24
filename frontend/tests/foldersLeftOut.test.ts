import { createDiskVaultBlock, noteText, resetVaultCacheBlock } from './helpers/syncVaultBlock'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { deleteDb, getNodeByPath } from '@/services/lego_blocks/integrations/dbBlock'
import { setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { getStoredSyncExcludedPathPrefixes, setFoldersLeftOutBlock, tidyFolderListBlock } from '@/services/lego_blocks/units/vaultSyncExclusionsBlock'
import { setFoldersNotIndexedOrch } from '@/services/orchestrators/vaultUiPreferencesOrch'
import { smartSync } from '@/services/orchestrators/vaultSyncOrch'

let vault: ReturnType<typeof createDiskVaultBlock>
beforeEach(() => {
  resetVaultCacheBlock()
  vault = createDiskVaultBlock({
    'journal/a.md': noteText({ uuid: 'a' }),
    'code/old app/readme.md': noteText({ uuid: 'b' }),
    'code/old app 2/readme.md': noteText({ uuid: 'c' }),
  })
  setVaultFSInstance(vault.fs)
})
afterEach(async () => { setFoldersLeftOutBlock([]); await deleteDb() })

const isIndexed = async (path: string) => Boolean(await getNodeByPath(path))

it('a folder left out is never read, not even at the very first sync', async () => {
  await setFoldersNotIndexedOrch(['code/old app/'])
  vault.resetCalls()
  await smartSync()
  expect(vault.calls.read).not.toContain('code/old app/readme.md')
  expect([await isIndexed('journal/a.md'), await isIndexed('code/old app/readme.md'), await isIndexed('code/old app 2/readme.md')]).toEqual([true, false, true])
})

it('it leaves the index when it is left out later, its files stay, and it comes back when taken in again', async () => {
  await smartSync()
  await setFoldersNotIndexedOrch(['code'])
  await smartSync()
  expect(await isIndexed('code/old app/readme.md')).toBe(false)
  expect(vault.files.has('code/old app/readme.md')).toBe(true)
  await setFoldersNotIndexedOrch([])
  await smartSync()
  expect(await isIndexed('code/old app/readme.md')).toBe(true)
})

it('is no line in the vault’s .gitignore: left out of search is not left out of the backup', async () => {
  await setFoldersNotIndexedOrch(['code'])
  await smartSync()
  expect(getStoredSyncExcludedPathPrefixes()).toEqual([])
})

it('takes a list as people and agents write it', () => {
  expect(tidyFolderListBlock(['/code/', 'code', 'a\\b', '../out', '.', '', 3])).toEqual(['code', 'a/b'])
  expect(tidyFolderListBlock('code')).toEqual([])
})
