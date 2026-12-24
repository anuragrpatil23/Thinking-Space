// @vitest-environment jsdom
// Highlights know where their document is after it was renamed or moved, and a note without a uuid keeps its own.
import 'fake-indexeddb/auto'
import { beforeEach, expect, it, vi } from 'vitest'
import { setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import type { ReadingMarkBlock } from '@/services/lego_blocks/units/readingMarkBlock'
import { renameVaultPathOrch } from '@/services/orchestrators/fileSystemOrch'
import { loadReadingLibraryOrch } from '@/services/orchestrators/readingLibraryOrch'
import { openReadingMarksOrch, textReadingSourceOrch, type ReadingMarkSourceBlock } from '@/services/orchestrators/readingMarksOrch'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

const mark: ReadingMarkBlock = { kind: 'text', at: 1, upd: 1, quote: 'a passage worth keeping', loc: {}, color: 'yellow', del: 0 }
let vault: ReturnType<typeof createMemoryVaultFsBlock>
beforeEach(() => {
  localStorage.clear()
  localStorage.setItem('ltm-reading-install-id', 'aaaaaa')
  vault = createMemoryVaultFsBlock({ 'books/a.pdf': 'pdf', 'books/plain.md': 'a passage worth keeping' })
  vault.fs.rename = async (from, to) => {
    for (const [path, text] of [...vault.files]) {
      if (path !== from && !path.startsWith(`${from}/`)) continue
      vault.files.delete(path)
      vault.files.set(to + path.slice(from.length), text)
    }
  }
  const { list } = vault.fs
  vault.fs.list = async folder => (folder === '' ? { files: [], folders: ['books'] } : list(folder))
  setVaultFSInstance(vault.fs)
})
const pdf = (id: string): ReadingMarkSourceBlock => ({ id, kind: 'pdf', path: 'books/a.pdf', title: 'a' })
const inLibrary = async () => (await loadReadingLibraryOrch()).sources.map(({ source, marks }) => [source.path, source.title, marks.length])

it('the Reading tab opens a renamed PDF, marked on this device or only on another', async () => {
  vault.files.set('reading/highlights/pdf-1/bbbbbb.json', JSON.stringify({ v: 1, source: pdf('pdf-1'), marks: { theirs: { ...mark, upd: 900 } } }))
  await renameVaultPathOrch('books/a.pdf', 'Better name.pdf')
  await vi.waitFor(async () => expect(await inLibrary()).toEqual([['books/Better name.pdf', 'Better name', 1]]))
  expect(vault.files.get('reading/highlights/pdf-1/bbbbbb.json')).toContain('books/a.pdf')
})

it('also with its folder, while it is open and a mark is still being written', async () => {
  const open = openReadingMarksOrch(pdf('pdf-2'))
  await open.ready
  open.put('mine', mark)
  await renameVaultPathOrch('books', 'library')
  await vi.waitFor(async () => expect(await inLibrary()).toEqual([['library/a.pdf', 'a', 1]]))
  open.put('second', mark)
  await open.flush()
  expect(await inLibrary()).toEqual([['library/a.pdf', 'a', 2]])
  open.close()
})

it('a note without a uuid still shows its highlights after it was renamed, and has them once', async () => {
  const before = openReadingMarksOrch(textReadingSourceOrch('books/plain.md', null))
  await before.ready
  before.put('mine', mark)
  await renameVaultPathOrch('books/plain.md', 'plainer.md')
  before.close()
  const after = openReadingMarksOrch(textReadingSourceOrch('books/plainer.md', null))
  await vi.waitFor(() => expect(after.getLive().map(({ id }) => id)).toEqual(['mine']))
  await vi.waitFor(async () => expect(await inLibrary()).toEqual([['books/plainer.md', 'plainer', 1]]))
  after.close()
})

it('a document that another program moved is known at its new place once it was opened', async () => {
  vault.files.set('reading/highlights/pdf-3/aaaaaa.json', JSON.stringify({ v: 1, source: { ...pdf('pdf-3'), path: 'gone/a.pdf' }, marks: { mine: mark } }))
  const open = openReadingMarksOrch(pdf('pdf-3'))
  await open.ready
  await vi.waitFor(async () => expect(await inLibrary()).toEqual([['books/a.pdf', 'a', 1]]), { timeout: 3000 })
  open.close()
})
