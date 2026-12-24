// @vitest-environment jsdom
// A link written a moment ago follows a rename too: the index hears of a save only from the folder's watcher, and on
// the iPhone and iPad, which have none, when the app is come back to. docs/contracts/DURABILITY.md.
import 'fake-indexeddb/auto'
import { beforeEach, expect, it, vi } from 'vitest'

import { clearAllLinks, replaceVaultAssetIndex, replaceVaultFileIndex } from '@/services/lego_blocks/integrations/dbBlock'
import { resetVaultFSInstance, setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { renameVaultPathOrch } from '@/services/orchestrators/fileSystemOrch'
import { readMarkdownDocument, saveMarkdownDocument } from '@/services/orchestrators/markdownDocumentsOrch'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

let vault = createMemoryVaultFsBlock()
beforeEach(async () => {
  vault = createMemoryVaultFsBlock({ 'notes/a.md': 'A\n', 'notes/plan.md': 'The plan\n' })
  vault.fs.rename = async (from, to) => { vault.files.set(to, vault.files.get(from)!); vault.files.delete(from) }
  resetVaultFSInstance()
  setVaultFSInstance(vault.fs)
  await replaceVaultFileIndex([...vault.files.keys()].map(path => ({ path, size: 1, mtime: 1 })))
  await replaceVaultAssetIndex([])
  await clearAllLinks()
})

it('a link saved in the editor just before leads to the new name', async () => {
  const read = await readMarkdownDocument('notes/a.md')
  await saveMarkdownDocument({ path: 'notes/a.md', content: 'A, see [[notes/plan]]\n', baseMtime: read.mtime, baseHash: read.hash, baseContent: read.content })
  const { rename } = vault.fs
  vault.fs.rename = async () => { throw new Error('not just now') }
  await expect(renameVaultPathOrch('notes/plan.md', 'big plan.md')).rejects.toThrow('not just now')
  vault.fs.rename = rename
  await renameVaultPathOrch('notes/plan.md', 'big plan.md')
  await vi.waitFor(() => expect(vault.files.get('notes/a.md')).toContain('[[notes/big plan]]'))
})
