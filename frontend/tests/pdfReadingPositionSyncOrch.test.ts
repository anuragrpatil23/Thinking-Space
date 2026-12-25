import { beforeEach, describe, expect, it, vi } from 'vitest'

const files = new Map<string, string>()

vi.mock('@/services/lego_blocks/integrations/fsBlock', () => ({
  getVaultFS: () => ({
    exists: async (path: string) =>
      [...files.keys()].some((name) => name === path || name.startsWith(`${path}/`)),
    list: async (dir: string) => ({
      files: [...files.keys()]
        .filter((name) => name.startsWith(`${dir}/`))
        .map((name) => name.slice(dir.length + 1)),
      folders: [],
    }),
    read: async (path: string) => {
      const data = files.get(path)
      if (data === undefined) throw new Error('missing')
      return data
    },
  }),
}))

import { hasTextbookShelfBlock, lastReadWhereBlock } from '@/services/lego_blocks/units/readingStartBlock'
import { readLastReadDocumentsOrch, readRoamedPdfReadingPositionOrch } from '@/services/orchestrators/pdfReadingPositionSyncOrch'

const DIR = '.thinking-space/reading-positions'

describe('pdfReadingPositionSyncOrch', () => {
  beforeEach(() => files.clear())

  it('returns nothing when no device has published positions', async () => {
    expect(await readRoamedPdfReadingPositionOrch('books/a.pdf')).toBeNull()
  })

  it('takes the most recently read position across every device file', async () => {
    files.set(`${DIR}/aaaaaa.json`, JSON.stringify({
      'books/a.pdf': { page: 30, offset: 0.7, at: 1000 },
      'books/b.pdf': { page: 4, offset: 0, at: 5000 },
    }))
    files.set(`${DIR}/bbbbbb.json`, JSON.stringify({
      'books/a.pdf': { page: 50, offset: 0.2, at: 2000 },
    }))

    expect(await readRoamedPdfReadingPositionOrch('books/a.pdf'))
      .toEqual({ page: 50, offset: 0.2, at: 2000 })
    expect(await readRoamedPdfReadingPositionOrch('books/b.pdf'))
      .toEqual({ page: 4, offset: 0, at: 5000 })
    expect(await readRoamedPdfReadingPositionOrch('books/unread.pdf')).toBeNull()
  })

  it('lists what was read last on any device, newest first, without what is gone', async () => {
    files.set('books/a.pdf', '')
    files.set('books/c.epub', '')
    files.set(`${DIR}/aaaaaa.json`, JSON.stringify({
      'books/a.pdf': { page: 30, offset: 0.7, at: 1000 },
      'books/gone.pdf': { page: 4, offset: 0, at: 5000 },
    }))
    files.set(`${DIR}/bbbbbb.json`, JSON.stringify({
      'books/a.pdf': { page: 50, offset: 0.2, at: 2000 },
      'books/c.epub': { cfi: 'epubcfi(/6/2)', fraction: 0.42, at: 3000 },
    }))
    files.set(`${DIR}/cccccc.json`, 'not json')
    expect(await readLastReadDocumentsOrch(4)).toEqual([
      { path: 'books/c.epub', fraction: 0.42, at: 3000 },
      { path: 'books/a.pdf', page: 50, at: 2000 },
    ])
    expect(await readLastReadDocumentsOrch(1)).toHaveLength(1)

    files.set('books-too/d.pdf', '')
    files.set(`${DIR}/dddddd.json`, JSON.stringify({ 'books-too/d.pdf': { page: 1, offset: 0, at: 9000 } }))
    expect((await readLastReadDocumentsOrch(1, 'books')).map(({ path }) => path)).toEqual(['books/c.epub'])
  })

  it('says where a reader was, and whether there is a shelf to list', () => {
    expect(lastReadWhereBlock({ page: 15, at: 1_000 }, 2_000)).toBe('Page 15 · just now')
    expect(lastReadWhereBlock({ fraction: 0.416, at: 1_000 }, 2_000)).toBe('42% · just now')
    expect(hasTextbookShelfBlock(['Notes/a.md', 'AI-Textbooks/plan.md'])).toBe(false)
    expect(hasTextbookShelfBlock(['Work/AI-Textbooks/sea-textbook.md'])).toBe(true)
    expect(hasTextbookShelfBlock(['Work/model-diagrams/tide.md'])).toBe(true)
  })

  it('survives a corrupt or foreign file beside the good ones', async () => {
    files.set(`${DIR}/aaaaaa.json`, '{ not json')
    files.set(`${DIR}/notes.txt`, 'hello')
    files.set(`${DIR}/cccccc.json`, JSON.stringify({
      'books/a.pdf': { page: 9, offset: 0.5, at: 300 },
    }))

    expect(await readRoamedPdfReadingPositionOrch('books/a.pdf'))
      .toEqual({ page: 9, offset: 0.5, at: 300 })
  })
})
