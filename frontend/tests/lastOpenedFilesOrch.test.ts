import { expect, it, vi } from 'vitest'

const highlights = vi.hoisted(() => ({ fail: false }))
vi.mock('@/services/lego_blocks/integrations/fsBlock', () => ({ getVaultFS: () => ({}) }))
vi.mock('@/services/orchestrators/pdfReadingPositionSyncOrch', () => ({ readLastReadDocumentsOrch: async () => [{ path: 'books/a.pdf', at: 10 }, { path: 'books/b.epub', at: 50 }] }))
vi.mock('@/services/lego_blocks/integrations/thinkingspaceReadingBlock', () => ({ loadThinkingspaceReadingSessions: async () => [{ readingFilePath: 'books/a.pdf', endedIso: new Date(30).toISOString() }, { readingFilePath: 'books-too/c.md', endedIso: new Date(90).toISOString() }, {}] }))
vi.mock('@/services/orchestrators/readingLibraryOrch', () => ({ loadReadingLibraryOrch: async () => {
  if (highlights.fail) throw new Error('EIO')
  return { sources: [{ source: { path: 'books/b.epub' }, latest: 40 }, { source: { path: 'books/d.pdf' }, latest: 20 }] }
} }))

import { loadLastOpenedFilesOrch } from '@/services/orchestrators/lastOpenedFilesOrch'

it('the last time of each file of the folder, whichever record has it; one that cannot be read hides no other', async () => {
  expect(Object.fromEntries(await loadLastOpenedFilesOrch('books', 0))).toEqual({ 'books/a.pdf': 30, 'books/b.epub': 50, 'books/d.pdf': 20 })
  highlights.fail = true
  const said = vi.spyOn(console, 'warn').mockImplementation(() => {})
  expect(Object.fromEntries(await loadLastOpenedFilesOrch('books', 0))).toEqual({ 'books/a.pdf': 30, 'books/b.epub': 50 })
  expect(said).toHaveBeenCalledOnce()
})
