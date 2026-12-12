import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

class FakeRevisionHistoryFs {
  private readonly files = new Set<string>()
  private readonly dirs = new Set<string>([''])
  readonly deleted: string[] = []
  readonly written: Array<{ path: string; data: string | Uint8Array }> = []

  private normalize(path: string): string {
    return path.replace(/\\/g, '/').replace(/\/+$/g, '')
  }

  private ensureParentDirs(path: string): void {
    const normalized = this.normalize(path)
    const parts = normalized.split('/').filter(Boolean)
    let current = ''
    for (let i = 0; i < parts.length - 1; i += 1) {
      current = current ? `${current}/${parts[i]}` : parts[i]
      this.dirs.add(current)
    }
  }

  seedFile(path: string): void {
    const normalized = this.normalize(path)
    this.ensureParentDirs(normalized)
    this.files.add(normalized)
  }

  async exists(path: string): Promise<boolean> {
    const normalized = this.normalize(path)
    return this.files.has(normalized) || this.dirs.has(normalized)
  }

  async list(path: string): Promise<{ files: string[]; folders: string[] }> {
    const normalized = this.normalize(path)
    const files = new Set<string>()
    const folders = new Set<string>()
    const prefix = normalized ? `${normalized}/` : ''

    for (const filePath of this.files) {
      if (!filePath.startsWith(prefix)) continue
      const remainder = filePath.slice(prefix.length)
      if (!remainder || remainder.includes('/')) continue
      files.add(remainder)
    }

    for (const dirPath of this.dirs) {
      if (!dirPath || dirPath === normalized || !dirPath.startsWith(prefix)) continue
      const remainder = dirPath.slice(prefix.length)
      if (!remainder || remainder.includes('/')) continue
      folders.add(remainder)
    }

    return {
      files: [...files].sort(),
      folders: [...folders].sort(),
    }
  }

  async mkdir(path: string): Promise<void> {
    this.ensureParentDirs(`${path}/x`)
  }

  async write(path: string, data: string): Promise<void> {
    this.written.push({ path, data })
    this.seedFile(path)
  }

  async writeBytes(path: string, data: Uint8Array): Promise<void> {
    this.written.push({ path, data })
    this.seedFile(path)
  }

  async delete(path: string): Promise<void> {
    const normalized = this.normalize(path)
    this.deleted.push(normalized)
    this.files.delete(normalized)
  }
}

let fakeFs: FakeRevisionHistoryFs

vi.mock('@/services/lego_blocks/integrations/fsBlock', () => ({
  getVaultFS: () => fakeFs,
}))

describe('revisionHistoryBlock', () => {
  beforeEach(() => {
    vi.resetModules()
    fakeFs = new FakeRevisionHistoryFs()
  })

  it('keeps the latest five revision snapshots for the same source file', async () => {
    const marker = 'notes__a.md'
    fakeFs.seedFile('.thinking-space/revisions/2026-04-01/090000-000--notes__b.md')
    fakeFs.seedFile(`.thinking-space/revisions/2026-04-01/090000-000--${marker}`)
    fakeFs.seedFile(`.thinking-space/revisions/2026-04-02/090000-000--${marker}`)
    fakeFs.seedFile(`.thinking-space/revisions/2026-04-03/090000-000--${marker}`)
    fakeFs.seedFile(`.thinking-space/revisions/2026-04-04/090000-000--${marker}`)
    fakeFs.seedFile(`.thinking-space/revisions/2026-04-05/090000-000--${marker}`)
    fakeFs.seedFile(`.thinking-space/revisions/2026-04-06/090000-000--${marker}`)

    const { pruneRevisionHistoryBlock } = await import('@/services/lego_blocks/integrations/revisionHistoryBlock')
    await pruneRevisionHistoryBlock(`.thinking-space/revisions/2026-04-06/090000-000--${marker}`)

    expect(fakeFs.deleted).toEqual([
      `.thinking-space/revisions/2026-04-01/090000-000--${marker}`,
    ])
  })

  it('does nothing when the revision file name is malformed', async () => {
    fakeFs.seedFile('.thinking-space/revisions/2026-04-06/bad-file-name')

    const { pruneRevisionHistoryBlock } = await import('@/services/lego_blocks/integrations/revisionHistoryBlock')
    await pruneRevisionHistoryBlock('.thinking-space/revisions/2026-04-06/bad-file-name')

    expect(fakeFs.deleted).toEqual([])
  })

  describe('writing a snapshot', () => {
    beforeEach(() => {
      vi.useFakeTimers()
      vi.setSystemTime(new Date(2026, 1, 4, 5, 6, 7, 8))
    })
    afterEach(() => {
      vi.useRealTimers()
    })

    const snapshot = async (path: string, previous: string | Uint8Array) => {
      const { writeRevisionSnapshotBlock } = await import('@/services/lego_blocks/integrations/revisionHistoryBlock')
      return writeRevisionSnapshotBlock(path, previous)
    }
    const LONG_FOLDER = 'a b/'.repeat(80)

    // Both names recorded from the markdown writer before tables and Google
    // Docs shared it: a changed name strands every revision already on disk.
    it('names a snapshot by day, time and path', async () => {
      await expect(snapshot('notes/My note.md', 'before')).resolves
        .toBe('.thinking-space/revisions/2026-02-04/050607-008--notes__My_note.md')
      expect(fakeFs.written).toEqual([
        { path: '.thinking-space/revisions/2026-02-04/050607-008--notes__My_note.md', data: 'before' },
      ])
    })

    it('caps a long path, keeping a hash of the whole one', async () => {
      const path = await snapshot(`${LONG_FOLDER}end.md`, 'before')
      expect(path).toBe(`.thinking-space/revisions/2026-02-04/050607-008--${'a_b__'.repeat(36)}--6e2da535`)
      expect(path.split('/').pop()!.length).toBeLessThan(255)
    })

    it('keeps the bytes of a spreadsheet whose capped name lost its extension', async () => {
      const bytes = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0xff, 0x00])
      const path = await snapshot(`${LONG_FOLDER}book.xlsx`, bytes)
      expect(path.endsWith('.xlsx')).toBe(false)
      expect(fakeFs.written[0].data).toBe(bytes)
    })
  })
})
