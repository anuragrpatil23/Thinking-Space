import { beforeEach, describe, expect, it, vi } from 'vitest'

const files = new Map<string, string>()
let failWrites = false
let failReads = false
let away = ''

vi.mock('@/services/lego_blocks/integrations/fsBlock', () => ({
  getVaultFS: () => ({
    exists: async (path: string) =>
      [...files.keys()].some((name) => name === path || name.startsWith(`${path}/`)),
    mkdir: async () => {},
    list: async (dir: string) => ({
      files: [...files.keys()]
        .filter((name) => name.startsWith(`${dir}/`))
        .map((name) => name.slice(dir.length + 1)),
      folders: [],
    }),
    read: async (path: string) => {
      if (failReads || (away && path.endsWith(away))) throw new Error('not downloaded')
      const data = files.get(path)
      if (data === undefined) throw new Error('No such file')
      return data
    },
    write: async (path: string, data: string) => {
      if (failWrites) throw new Error('vault unreachable')
      files.set(path, data)
    },
  }),
}))

vi.mock('@/services/lego_blocks/units/storageKeyBlock', () => ({
  getReadingInstallIdBlock: () => 'aaaaaa',
}))

const store = new Map<string, string>()
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => { store.set(key, value) },
    removeItem: (key: string) => { store.delete(key) },
  },
})

import { drainReadingMarkJournalOrch, openReadingMarksOrch } from '@/services/orchestrators/readingMarksOrch'
import {
  parseReadingMarkFileBlock,
  serializeReadingMarkFileBlock,
  type ReadingMarkBlock,
} from '@/services/lego_blocks/units/readingMarkBlock'
import { readReadingMarkJournalBlock } from '@/services/lego_blocks/units/readingMarkJournalBlock'

let counter = 0
function freshSource() {
  counter += 1
  return { id: `pdf-test${counter}`, kind: 'pdf' as const, path: `Books/${counter}.pdf` }
}

function mark(overrides: Partial<ReadingMarkBlock> = {}): ReadingMarkBlock {
  return { kind: 'text', at: 100, upd: 100, quote: 'q', loc: { page: 1 }, color: 'yellow', del: 0, ...overrides }
}

function onDisk(sourceId: string, name: string) {
  const raw = files.get(`reading/highlights/${sourceId}/${name}`)
  return raw ? parseReadingMarkFileBlock(raw) : null
}

describe('readingMarksOrch', () => {
  beforeEach(() => {
    files.clear()
    store.clear()
    failWrites = false
    failReads = false
    away = ''
  })

  it('keeps the highlights of another device on screen while its file cannot be read, and shows its own once they can be', async () => {
    const source = freshSource()
    const put = (install: string, id: string) => files.set(`reading/highlights/${source.id}/${install}.json`, serializeReadingMarkFileBlock({ v: 1, source, marks: { [id]: mark() } } as never))
    put('bbbbbb', 'theirs')
    put('aaaaaa', 'mine')
    away = 'aaaaaa.json'
    const session = openReadingMarksOrch(source)
    const shown = () => session.getLive().map(({ id }) => id).sort()
    await session.reload()
    expect(shown()).toEqual(['theirs'])
    away = 'bbbbbb.json'
    await session.reload()
    expect(shown()).toEqual(['mine', 'theirs'])
  })


  it('journals a mark the moment it is made and clears it once the vault has it', async () => {
    const source = freshSource()
    const session = openReadingMarksOrch(source)
    await session.ready
    session.put('m1', mark())
    expect(readReadingMarkJournalBlock().map((entry) => entry.id)).toEqual(['m1'])
    expect(session.getLive().map((entry) => entry.id)).toEqual(['m1'])

    await session.flush()
    expect(Object.keys(onDisk(source.id, 'aaaaaa.json')?.marks ?? {})).toEqual(['m1'])
    expect(readReadingMarkJournalBlock()).toEqual([])
    expect(session.getStatus()).toBe('saved')
    session.close()
  })

  it('keeps the journal when the vault write fails', async () => {
    const source = freshSource()
    const session = openReadingMarksOrch(source)
    await session.ready
    failWrites = true
    session.put('m1', mark())
    await session.flush()
    expect(session.getStatus()).toBe('failed')
    expect(readReadingMarkJournalBlock()).toHaveLength(1)

    failWrites = false
    await session.flush()
    expect(onDisk(source.id, 'aaaaaa.json')?.marks.m1).toBeTruthy()
    expect(readReadingMarkJournalBlock()).toEqual([])
    session.close()
  })

  it('writes text and ink to separate files, and only this install’s', async () => {
    const source = freshSource()
    files.set(`reading/highlights/${source.id}/bbbbbb.json`, serializeReadingMarkFileBlock({
      v: 1, source, marks: { theirs: mark({ upd: 50, color: 'green' }) },
    }))
    const before = files.get(`reading/highlights/${source.id}/bbbbbb.json`)

    const session = openReadingMarksOrch(source)
    await session.ready
    expect(session.getLive().map((entry) => entry.id)).toEqual(['theirs'])

    session.put('ink1', mark({ kind: 'ink', strokes: [[1, 2, 3, 4]], dims: 2 }))
    /* Changing another device's mark writes a newer copy into our own file. */
    session.put('theirs', { ...session.get('theirs')!, color: 'pink' })
    await session.flush()

    expect(files.get(`reading/highlights/${source.id}/bbbbbb.json`)).toBe(before)
    expect(onDisk(source.id, 'aaaaaa.json')?.marks.theirs.color).toBe('pink')
    expect(Object.keys(onDisk(source.id, 'aaaaaa.ink.json')?.marks ?? {})).toEqual(['ink1'])
    expect(session.get('theirs')?.color).toBe('pink')
    session.close()
  })

  it('deleting leaves a tombstone, so the other device’s copy cannot bring it back', async () => {
    const source = freshSource()
    files.set(`reading/highlights/${source.id}/bbbbbb.json`, serializeReadingMarkFileBlock({
      v: 1, source, marks: { theirs: mark({ upd: 50 }) },
    }))
    const session = openReadingMarksOrch(source)
    await session.ready
    session.remove('theirs')
    await session.flush()
    await session.reload()

    expect(session.getLive()).toEqual([])
    expect(session.has('theirs')).toBe(true)
    expect(onDisk(source.id, 'aaaaaa.json')?.marks.theirs.del).toBeGreaterThan(0)
    session.close()
  })

  it('recovers a journalled mark the previous run never wrote', async () => {
    const source = freshSource()
    const first = openReadingMarksOrch(source)
    await first.ready
    failWrites = true
    first.put('lost', mark())
    await first.flush()
    first.close()
    await Promise.resolve()

    failWrites = false
    await drainReadingMarkJournalOrch()
    expect(onDisk(source.id, 'aaaaaa.json')?.marks.lost).toBeTruthy()
    expect(readReadingMarkJournalBlock()).toEqual([])
  })

  it('folds in what another window of this install wrote, instead of overwriting it', async () => {
    const source = freshSource()
    const session = openReadingMarksOrch(source)
    await session.ready
    files.set(`reading/highlights/${source.id}/aaaaaa.json`, serializeReadingMarkFileBlock({
      v: 1, source, marks: { otherWindow: mark({ upd: 900 }) },
    }))
    session.put('mine', mark())
    await session.flush()
    expect(Object.keys(onDisk(source.id, 'aaaaaa.json')?.marks ?? {}).sort()).toEqual(['mine', 'otherWindow'])
    session.close()
  })

  it('never writes over this device\'s file while it cannot be read', async () => {
    const source = freshSource()
    const path = `reading/highlights/${source.id}/aaaaaa.json`
    files.set(path, serializeReadingMarkFileBlock({ v: 1, source, marks: { old: mark() } }))
    failReads = true
    const session = openReadingMarksOrch(source)
    await session.ready
    session.put('new', mark())
    await session.flush()
    await drainReadingMarkJournalOrch()
    expect(Object.keys(onDisk(source.id, 'aaaaaa.json')!.marks)).toEqual(['old'])
    expect(readReadingMarkJournalBlock().map((entry) => entry.id)).toEqual(['new'])
    failReads = false
    await session.flush()
    expect(Object.keys(onDisk(source.id, 'aaaaaa.json')!.marks).sort()).toEqual(['new', 'old'])
  })

  it('keeps a copy of a damaged file before it writes a new one', async () => {
    const source = freshSource()
    const path = `reading/highlights/${source.id}/aaaaaa.json`
    files.set(path, '{"v":1,"marks":{"old"')
    const session = openReadingMarksOrch(source)
    await session.ready
    session.put('new', mark())
    await session.flush()
    expect([...files].some(([name, text]) => name.startsWith(`${path}.damaged-`) && text.includes('"old"'))).toBe(true)
    expect(Object.keys(onDisk(source.id, 'aaaaaa.json')!.marks)).toEqual(['new'])
  })

  it('writes back what a later version put in the file', async () => {
    const source = freshSource()
    const path = `reading/highlights/${source.id}/aaaaaa.json`
    files.set(path, JSON.stringify({ v: 1, source: { ...source, isbn: '1' }, folded: true, marks: { old: { ...mark(), stars: 3 }, drawn: { kind: 'shape', upd: 1 } } }))
    const session = openReadingMarksOrch(source)
    await session.ready
    session.put('new', mark())
    await session.flush()
    expect(JSON.parse(files.get(path)!)).toMatchObject({ source: { isbn: '1' }, folded: true, marks: { old: { stars: 3 }, drawn: { kind: 'shape' }, new: { quote: 'q' } } })
  })

  it('takes a file whose marks are something else for damaged, not for empty', async () => {
    const source = freshSource()
    const path = `reading/highlights/${source.id}/aaaaaa.json`
    files.set(path, JSON.stringify({ v: 1, source, marks: [mark({ quote: 'old' })] }))
    const session = openReadingMarksOrch(source)
    await session.ready
    session.put('new', mark())
    await session.flush()
    expect([...files].some(([name, text]) => name.startsWith(`${path}.damaged-`) && text.includes('"old"'))).toBe(true)
  })
})
