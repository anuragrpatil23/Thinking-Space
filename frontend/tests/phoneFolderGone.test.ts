// @vitest-environment jsdom
// The vault's folder gone, or not permitted any more: said, and never taken for a vault with nothing in it.
import 'fake-indexeddb/auto'
import { expect, it, vi } from 'vitest'

import { CapacitorVaultFS } from '@/services/lego_blocks/integrations/capacitorVaultFsBlock'
import { setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { getVaultFileIndexPaths } from '@/services/lego_blocks/integrations/dbBlock'
import { incrementalSync } from '@/services/orchestrators/vaultSyncOrch'

const shell = vi.hoisted(() => ({ gone: false }))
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
// As the plugin does where nothing can be listed for a moment: no files, and no error.
vi.mock('@capacitor/filesystem', () => ({ Directory: {}, Encoding: {}, Filesystem: { readdir: async () => ({ files: [] }), readFile: async () => { throw new Error('gone') } } }))

it('the notes stay in the list, and the sync says why it could not', async () => {
  const vault = new CapacitorVaultFS('/private/iCloud/Vault')
  setVaultFSInstance(vault)
  await incrementalSync(0, vault)
  expect(await getVaultFileIndexPaths()).toEqual(['a.md'])
  shell.gone = true
  await expect(incrementalSync(0, vault)).rejects.toThrow('cannot be reached')
  expect(await getVaultFileIndexPaths()).toEqual(['a.md'])
})
