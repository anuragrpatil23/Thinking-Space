// @vitest-environment jsdom
// The vault's folder gone, or not permitted any more: said, and never taken for a vault with nothing in it.
import 'fake-indexeddb/auto'
import { expect, it, vi } from 'vitest'

import { CapacitorVaultFS } from '@/services/lego_blocks/integrations/capacitorVaultFsBlock'
import { setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { getVaultFileIndexPaths } from '@/services/lego_blocks/integrations/dbBlock'
import { findFreeNoteFilenameBlock } from '@/services/lego_blocks/integrations/freeNoteFilenameBlock'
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
    isThere: async () => { if (shell.gone) throw Object.assign(new Error('Your Thinking Space folder cannot be reached.'), { code: 'NO_FOLDER' }); return { isThere: false } },
    list: async () => { if (shell.gone) throw Object.assign(new Error('Your Thinking Space folder cannot be reached.'), { code: 'NO_FOLDER' }); return { entries: [] } },
  }),
}))

it('the notes stay in the list, and the sync says why it could not', async () => {
  const vault = new CapacitorVaultFS('/private/iCloud/Vault')
  setVaultFSInstance(vault)
  await incrementalSync(0, vault)
  expect(await getVaultFileIndexPaths()).toEqual(['a.md'])
  shell.gone = true
  await expect(incrementalSync(0, vault)).rejects.toThrow('cannot be reached')
  expect(await getVaultFileIndexPaths()).toEqual(['a.md'])
})

it('a folder nobody can list is not an empty one', async () => {
  const vault = new CapacitorVaultFS('/private/iCloud/Vault')
  shell.gone = true
  await expect(vault.list('')).rejects.toThrow('cannot be reached')
})

it('a new note says that, and not that every name is taken', async () => {
  setVaultFSInstance(new CapacitorVaultFS('/private/iCloud/Vault'))
  shell.gone = false
  expect(await findFreeNoteFilenameBlock('thoughts', 'a.md')).toBe('a.md')
  shell.gone = true
  await expect(findFreeNoteFilenameBlock('thoughts', 'a.md')).rejects.toThrow('cannot be reached')
})
