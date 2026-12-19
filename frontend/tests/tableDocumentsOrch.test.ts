// Loaded with the file, where no time limit applies; the imports inside the tests then return at once.
import '@/services/orchestrators/tableDocumentsOrch'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// The save path only: a snapshot of what was on disk lands before the new table.
const files = new Map<string, string>()
const writes: Array<[path: string, data: string]> = []

const fakeFs = {
  stat: async (path: string) => ({ size: files.get(path)!.length, mtime: 1, ctime: 1 }),
  read: async (path: string) => files.get(path)!,
  write: async (path: string, data: string) => {
    writes.push([path, data])
    files.set(path, data)
  },
  exists: async () => true,
  mkdir: async () => {},
  list: async () => ({ files: [], folders: [] }),
  delete: async () => {},
}

vi.mock('@/services/lego_blocks/integrations/fsBlock', () => ({ getVaultFS: () => fakeFs }))

describe('saveTableDocument', () => {
  beforeEach(() => {
    files.clear()
    writes.length = 0
  })

  it.each([
    ['a short path', 'data/t.csv'],
    ['a path too long to be a filename', `${'folder/'.repeat(50)}t.csv`],
  ])('snapshots the previous text first, for %s', async (_label, path) => {
    files.set(path, 'a,b\n1,2\n')
    const { readTableDocument, saveTableDocument } = await import('@/services/orchestrators/tableDocumentsOrch')
    const opened = await readTableDocument(path)
    const sheet = opened.document.sheets[0]
    sheet.rows[1][0] = { ...sheet.rows[1][0], value: '9' }

    const saved = await saveTableDocument({
      path,
      document: opened.document,
      baseMtime: opened.mtime,
      baseHash: opened.hash,
    })

    expect(writes[0]).toEqual([saved.revision_path, 'a,b\n1,2\n'])
    expect(writes[1][0]).toBe(path)
    expect(writes[1][1]).toContain('9,2')
    expect(saved.revision_path!.split('/').pop()!.length).toBeLessThan(255)
  })
})
