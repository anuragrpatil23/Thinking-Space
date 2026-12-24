// Two windows of the app share an install, so they share its files of marks.
import { beforeEach, describe, expect, it, vi } from 'vitest'

const shared = vi.hoisted(() => ({
  files: new Map<string, string>(),
  unreadable: new Set<string>(),
  heard: new Set<(change: { relPath: string }) => void>(),
}))
const later = () => new Promise((resolve) => setTimeout(resolve, 2))

vi.mock('@/services/lego_blocks/integrations/fsBlock', () => ({
  getVaultFS: () => ({
    exists: async (path: string) => !shared.unreadable.has(path)
      && (path === '' || [...shared.files.keys()].some((name) => name === path || name.startsWith(`${path}/`))),
    mkdir: async () => {},
    stat: async (path: string) => {
      if (shared.unreadable.has(path)) throw new Error('EIO: i/o error')
      throw new Error('ENOENT: no such file or directory')
    },
    list: async (dir: string) => {
      if (shared.unreadable.has(dir)) throw new Error('EIO: i/o error')
      const rest = [...shared.files.keys()].filter((name) => name.startsWith(`${dir}/`)).map((name) => name.slice(dir.length + 1).split('/'))
      return {
        files: rest.filter((parts) => parts.length === 1).map(([name]) => name),
        folders: [...new Set(rest.filter((parts) => parts.length > 1).map(([name]) => name))],
      }
    },
    read: async (path: string) => {
      await later()
      if (shared.unreadable.has(path)) throw new Error('EIO: i/o error')
      const text = shared.files.get(path)
      if (text === undefined) throw new Error('ENOENT: no such file or directory')
      return text
    },
    write: async (path: string, text: string) => { await later(); shared.files.set(path, text) },
  }),
}))
vi.mock('@/services/lego_blocks/integrations/vaultExternalChangeBlock', () => ({
  subscribeExternalVaultChangesBlock: (handler: (change: { relPath: string }) => void) => {
    shared.heard.add(handler)
    return () => { shared.heard.delete(handler) }
  },
}))

const kept = new Map<string, string>()
vi.stubGlobal('localStorage', {
  getItem: (key: string) => kept.get(key) ?? null,
  setItem: (key: string, value: string) => { kept.set(key, value) },
  removeItem: (key: string) => { kept.delete(key) },
})
vi.stubGlobal('document', { visibilityState: 'visible', addEventListener: () => {} })
const held = new Map<string, Promise<unknown>>()
vi.stubGlobal('navigator', {
  locks: {
    request: (name: string, work: () => Promise<unknown>) => {
      const next = (held.get(name) ?? Promise.resolve()).then(work, work)
      held.set(name, next)
      return next
    },
  },
})

import type { ReadingMarkBlock } from '@/services/lego_blocks/units/readingMarkBlock'

const oneWindow = await import('@/services/orchestrators/readingMarksOrch')
vi.resetModules()
const otherWindow = await import('@/services/orchestrators/readingMarksOrch')
const library = await import('@/services/orchestrators/readingLibraryOrch')

const source = { id: 'pdf-one', kind: 'pdf' as const, path: 'Books/one.pdf' }
const dir = `reading/highlights/${source.id}`
const mark = (more: Partial<ReadingMarkBlock> = {}): ReadingMarkBlock =>
  ({ kind: 'text', at: 100, upd: 100, quote: 'a passage worth keeping', loc: { page: 1 }, color: 'yellow', del: 0, ...more })
const fileOf = (marks: Record<string, ReadingMarkBlock>) => JSON.stringify({ v: 1, source, marks })
const idsOnDisk = () => Object.keys(JSON.parse(shared.files.get(`${dir}/aaaaaa.json`)!).marks).sort()

describe('highlights in two windows, and while the folder cannot be read', () => {
  beforeEach(() => {
    shared.files.clear()
    shared.unreadable.clear()
    kept.clear()
    kept.set('ltm-reading-install-id', 'aaaaaa')
  })

  it('both windows\' marks are on the disk when they save at the same moment', async () => {
    const [a, b] = [oneWindow.openReadingMarksOrch(source), otherWindow.openReadingMarksOrch(source)]
    await Promise.all([a.ready, b.ready])
    a.put('a', mark())
    b.put('b', mark())
    await Promise.all([a.flush(), b.flush()])
    expect(idsOnDisk()).toEqual(['a', 'b'])
    a.close(); b.close(); await Promise.all([a.flush(), b.flush()])
  })

  it('a mark made or deleted in one window is seen in the other', async () => {
    const [a, b] = [oneWindow.openReadingMarksOrch(source), otherWindow.openReadingMarksOrch(source)]
    await Promise.all([a.ready, b.ready])
    const told = () => { for (const handler of shared.heard) handler({ relPath: `${dir}/aaaaaa.json` }) }
    a.put('a', mark())
    await a.flush()
    told()
    await vi.waitFor(() => expect(b.getLive().map(({ id }) => id)).toEqual(['a']))
    a.remove('a')
    await a.flush()
    told()
    await vi.waitFor(() => expect(b.getLive()).toEqual([]))
    a.close(); b.close(); await Promise.all([a.flush(), b.flush()])
  })

  it('another device\'s marks stay on the page when its file cannot be read for a moment', async () => {
    shared.files.set(`${dir}/bbbbbb.json`, fileOf({ theirs: mark() }))
    const a = oneWindow.openReadingMarksOrch(source)
    await a.ready
    for (const path of [`${dir}/bbbbbb.json`, dir]) {
      shared.unreadable.add(path)
      await a.reload()
      expect(a.getLive().map(({ id }) => id)).toEqual(['theirs'])
    }
    a.close(); await a.flush()
  })

  it('a mark dated in the future can be deleted', async () => {
    shared.files.set(`${dir}/bbbbbb.json`, fileOf({ theirs: mark({ upd: Date.now() + 3_600_000 }) }))
    const a = oneWindow.openReadingMarksOrch(source)
    await a.ready
    a.remove('theirs')
    expect(a.getLive()).toEqual([])
    await a.flush()
    await a.reload()
    expect(a.getLive()).toEqual([])
    a.close(); await a.flush()
  })

  it('a folder that cannot be read is not a library without highlights', async () => {
    expect((await library.loadReadingLibraryOrch()).total).toBe(0)
    shared.files.set(`${dir}/bbbbbb.json`, fileOf({ theirs: mark() }))
    shared.unreadable.add('reading/highlights')
    await expect(library.loadReadingLibraryOrch()).rejects.toThrow('EIO')
  })

  it('two cards answered quickly are both kept', async () => {
    await Promise.all(['one', 'two', 'three'].map((id) => library.recordReadingReviewOrch(`pdf-one/${id}`, 'never')))
    const log = [...shared.files].find(([name]) => name.startsWith('reading/review/'))![1]
    expect(log.trim().split('\n').map((line) => JSON.parse(line).key)).toEqual(['pdf-one/one', 'pdf-one/two', 'pdf-one/three'])
  })
})
