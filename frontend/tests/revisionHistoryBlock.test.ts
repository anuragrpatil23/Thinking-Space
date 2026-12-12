import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

class FakeRevisionHistoryFs {
  private readonly files = new Set<string>()
  private readonly dirs = new Set<string>([''])
  readonly deleted: string[] = []
  listed: string[] = []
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

  paths(): string[] {
    return [...this.files]
  }

  removeBehindOurBack(path: string): void {
    this.files.delete(path)
  }

  async exists(path: string): Promise<boolean> {
    const normalized = this.normalize(path)
    return this.files.has(normalized) || this.dirs.has(normalized)
  }

  async list(path: string): Promise<{ files: string[]; folders: string[] }> {
    const normalized = this.normalize(path)
    this.listed.push(normalized)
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

  describe('pruning over a long history', () => {
    const ROOT = '.thinking-space/revisions'
    const day = (n: number) => `2026-${String(1 + Math.floor(n / 28)).padStart(2, '0')}-${String(1 + (n % 28)).padStart(2, '0')}`
    const at = (n: number, time: string, marker: string) => `${ROOT}/${day(n)}/${time}--${marker}`
    const TODAY = 100
    const save = async (time: string, marker: string, n = TODAY) => {
      const { pruneRevisionHistoryBlock } = await import('@/services/lego_blocks/integrations/revisionHistoryBlock')
      fakeFs.seedFile(at(n, time, marker))
      fakeFs.listed = []
      await pruneRevisionHistoryBlock(at(n, time, marker))
      return fakeFs.listed.length
    }
    const kept = (marker: string) => fakeFs.paths().filter((path) => path.endsWith(`--${marker}`)).sort()

    beforeEach(() => {
      for (let n = 0; n < TODAY; n += 1) fakeFs.seedFile(at(n, '090000-000', `other-${n}.md`))
      for (const n of [10, 20, 30, 40, 50]) fakeFs.seedFile(at(n, '090000-000', 'a.md'))
    })

    it('keeps the newest five on every save, without listing every day again', async () => {
      expect(await save('100000-000', 'a.md')).toBe(102)
      expect(kept('a.md')).toEqual([
        at(20, '090000-000', 'a.md'), at(30, '090000-000', 'a.md'), at(40, '090000-000', 'a.md'),
        at(50, '090000-000', 'a.md'), at(TODAY, '100000-000', 'a.md'),
      ])

      // The root, today, and the days this note still has snapshots in.
      expect(await save('100001-000', 'a.md')).toBeLessThanOrEqual(7)
      for (const time of ['100002-000', '100003-000', '100004-000', '100005-000']) await save(time, 'a.md')
      expect(kept('a.md')).toEqual(
        ['100001-000', '100002-000', '100003-000', '100004-000', '100005-000'].map((t) => at(TODAY, t, 'a.md')),
      )
      expect(await save('100006-000', 'a.md')).toBe(2)
    })

    it('never counts a snapshot deleted elsewhere as one of the five', async () => {
      await save('100000-000', 'a.md')
      fakeFs.removeBehindOurBack(at(50, '090000-000', 'a.md'))
      fakeFs.deleted.length = 0

      await save('100001-000', 'a.md')
      expect(fakeFs.deleted).toEqual([])
      expect(kept('a.md')).toHaveLength(5)
    })

    it('finds a snapshot synced into an old day from the next day on', async () => {
      await save('100000-000', 'a.md')
      fakeFs.seedFile(at(5, '080000-000', 'a.md'))
      await save('100001-000', 'a.md')
      expect(kept('a.md')).toContain(at(5, '080000-000', 'a.md'))

      await save('090000-000', 'a.md', TODAY + 1)
      expect(kept('a.md')).not.toContain(at(5, '080000-000', 'a.md'))
      expect(kept('a.md')).toHaveLength(5)
    })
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
