// @vitest-environment jsdom
// The vault's folder gone, or not permitted any more: said, and never taken for a vault with nothing in it.
import 'fake-indexeddb/auto'
import { expect, it, vi } from 'vitest'

import { CapacitorVaultFS } from '@/services/lego_blocks/integrations/capacitorVaultFsBlock'
import { setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { getVaultFileIndexPaths } from '@/services/lego_blocks/integrations/dbBlock'
import { incrementalSync } from '@/services/orchestrators/vaultSyncOrch'

const shell = vi.hoisted(() => ({ gone: false, made: [] as string[] }))
vi.mock('@capacitor/core', async original => ({
  ...await original<object>(),
  registerPlugin: () => ({
    walk: async () => {
      if (shell.gone) throw Object.assign(new Error('Your Thinking Space folder cannot be reached.'), { code: 'NO_FOLDER' })
      return { files: [{ path: 'a.md', size: 5, mtime: 1000, ctime: 1000 }] }
    },
    read: async () => ({ data: 'words' }),
  }),
}))
vi.mock('@capacitor/filesystem', () => ({ Directory: {}, Encoding: {}, Filesystem: { mkdir: async ({ path }: { path: string }) => { shell.made.push(path) }, readdir: async () => { if (shell.gone) throw new Error('does not exist'); return { files: [] } }, readFile: async () => { throw new Error('gone') } } }))

it('the notes stay in the list, and the sync says why it could not', async () => {
  const vault = new CapacitorVaultFS('/private/iCloud/Vault')
  setVaultFSInstance(vault)
  await incrementalSync(0, vault)
  expect(await getVaultFileIndexPaths()).toEqual(['a.md'])
  shell.gone = true
  await expect(incrementalSync(0, vault)).rejects.toThrow('cannot be reached')
  expect(await getVaultFileIndexPaths()).toEqual(['a.md'])
})

it('the folder is not made again, empty, with the first folder inside it', async () => {
  const vault = new CapacitorVaultFS('/private/iCloud/Vault')
  shell.gone = false
  await vault.mkdir('.thinking-space/drafts')
  expect(shell.made).toHaveLength(1)
  shell.gone = true
  await expect(vault.mkdir('.thinking-space/drafts')).rejects.toThrow()
  expect(shell.made).toHaveLength(1)
})
