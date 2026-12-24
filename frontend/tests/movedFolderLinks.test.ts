// @vitest-environment jsdom
// The links in the notes themselves after a move (docs/contracts/DURABILITY.md): every note that
// can be written follows, and the person hears of the ones that could not.
import 'fake-indexeddb/auto'
import { beforeEach, expect, it, vi } from 'vitest'

import { bulkUpsertLinks, clearAllLinks, replaceVaultFileIndex } from '@/services/lego_blocks/integrations/dbBlock'
import { resetVaultFSInstance, setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { rewriteMovedPathReferencesOrch } from '@/services/orchestrators/movedPathReferencesOrch'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

const told = vi.hoisted(() => [] as string[])
vi.mock('@/services/lego_blocks/units/debugLogBlock', async original => ({ ...await original<object>(), tellFailureBlock: (words: string) => { told.push(words) } }))
vi.mock('@/services/orchestrators/vaultSyncOrch', () => ({ syncSingleFile: async () => true }))

const LINK = 'See [[notes/old/plan]]\n'
let vault = createMemoryVaultFsBlock()
/** The folder notes/old is notes/new on the disk already, as it is when this runs. */
beforeEach(async () => {
  told.length = 0
  vault = createMemoryVaultFsBlock({ 'a.md': LINK, 'b.md': LINK, 'c.md': LINK, 'notes/new/plan.md': 'The plan\n', 'notes/new/inside.md': LINK })
  resetVaultFSInstance()
  setVaultFSInstance(vault.fs)
  await replaceVaultFileIndex([...vault.files.keys()].map(path => ({ path, size: 1, mtime: 1 })))
  await clearAllLinks()
  await bulkUpsertLinks(['a.md', 'b.md', 'c.md', 'notes/old/inside.md'].map(sourceFilePath => ({ sourceFilePath, targetFilePath: 'notes/old/plan.md', rawTarget: 'notes/old/plan', linkType: 'wikilink' })) as never)
})
const text = (path: string) => vault.files.get(path)

it('a note inside the moved folder follows too', async () => {
  await rewriteMovedPathReferencesOrch('notes/old', 'notes/new')
  expect(['a.md', 'b.md', 'c.md', 'notes/new/inside.md'].map(text)).toEqual(Array(4).fill('See [[notes/new/plan]]\n'))
  expect(told).toEqual([])
})

it('one that cannot be read or written stops no other, and is named', async () => {
  const { read, write } = vault.fs
  vault.fs.read = async path => { if (path === 'a.md') throw new Error('not just now'); return read.call(vault.fs, path) }
  vault.fs.write = async (path, data) => { if (path === 'b.md') throw new Error('disk full'); return write.call(vault.fs, path, data) }
  await rewriteMovedPathReferencesOrch('notes/old', 'notes/new').catch(() => undefined)
  expect(text('c.md')).toBe('See [[notes/new/plan]]\n')
  expect([text('a.md'), text('b.md')]).toEqual([LINK, LINK])
  expect(told.join()).toMatch(/a\.md.*b\.md/)
})
