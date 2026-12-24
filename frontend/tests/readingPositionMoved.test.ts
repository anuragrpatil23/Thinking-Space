// @vitest-environment jsdom
// A PDF or a book that is renamed or moved opens where it was left.
import 'fake-indexeddb/auto'
import { beforeEach, expect, it } from 'vitest'
import { setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { readEpubReadingPositionBlock, writeEpubReadingPositionBlock } from '@/services/lego_blocks/units/epubReaderBlock'
import { onFileMovedBlock } from '@/services/lego_blocks/units/openFilesBlock'
import { readPdfReadingPositionBlock, writePdfReadingPositionBlock } from '@/services/lego_blocks/units/pdfReadingPositionBlock'
import { renameVaultPathOrch } from '@/services/orchestrators/fileSystemOrch'
import { readLastReadDocumentsOrch } from '@/services/orchestrators/pdfReadingPositionSyncOrch'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

let vault: ReturnType<typeof createMemoryVaultFsBlock>
beforeEach(() => {
  localStorage.clear()
  vault = createMemoryVaultFsBlock({ 'books/a.pdf': 'pdf', 'books/b.epub': 'epub', 'books/c.pdf': 'pdf' })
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
const settle = () => new Promise(resolve => setTimeout(resolve, 30))

it('on this device, already when the open file comes up at its new path', async () => {
  writePdfReadingPositionBlock('books/a.pdf', { page: 212, offset: 0.5 }, 50)
  const seen: unknown[] = []
  const stop = onFileMovedBlock((_from, to) => { seen.push(readPdfReadingPositionBlock(to)) })
  await renameVaultPathOrch('books/a.pdf', 'Better name.pdf')
  stop()
  expect(seen).toEqual([{ page: 212, offset: 0.5, at: 50 }])
  await settle()
  expect((await readLastReadDocumentsOrch(5)).map(({ path, page }) => [path, page])).toEqual([['books/Better name.pdf', 212]])
})

it('with its whole folder, a book too, and one only read on another device', async () => {
  writeEpubReadingPositionBlock('books/b.epub', 'epubcfi(/6/4!/4/2)', 0.4, 60)
  vault.files.set('.thinking-space/reading-positions/abcdef12.json', JSON.stringify({ 'books/c.pdf': { page: 9, offset: 0, at: 70 } }))
  await renameVaultPathOrch('books', 'library')
  await settle()
  expect(readEpubReadingPositionBlock('library/b.epub')).toMatchObject({ fraction: 0.4, at: 60 })
  expect(readPdfReadingPositionBlock('library/c.pdf')).toMatchObject({ page: 9, at: 70 })
})
