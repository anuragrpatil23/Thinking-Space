// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'

// The device's own copy of the files, a row a month, which outlives a start; off: it has none.
type Row = { month: string; fingerprint: string }
const mirror = vi.hoisted(() => ({ on: false, rows: new Map<string, { month: string; fingerprint: string }>(), wrote: [] as string[] }))
vi.mock('@/services/lego_blocks/integrations/aiActivitySnapshotStoreBlock', () => ({
  readMirroredMonthsBlock: async (_v: number, _root: string, fingerprints: Map<string, string>) =>
    structuredClone([...mirror.rows.values()].filter(row => fingerprints.get(row.month) === row.fingerprint)),
  writeMirroredMonthsBlock: async (_v: number, _root: string, rows: Row[], there: Iterable<string>) => {
    if (!mirror.on) return
    const known = new Set(there)
    for (const month of [...mirror.rows.keys()]) if (!known.has(month)) mirror.rows.delete(month)
    for (const row of rows) { mirror.rows.set(row.month, structuredClone(row)); mirror.wrote.push(row.month) }
  },
}))
const quitting = vi.hoisted(() => [] as (() => unknown)[])
vi.mock('@/services/lego_blocks/units/beforeQuitBlock', () => ({ beforeQuitBlock: (run: () => unknown) => { quitting.push(run); return () => undefined } }))

import {
  keepAiActivityCacheBlock,
  readAiActivityCacheStoreBlock,
  resetAiActivityCacheStoreBlock,
  writeAiActivityCacheStoreBlock,
} from '@/services/lego_blocks/integrations/aiActivityCacheStoreBlock'
import type { ParsedSession } from '@/services/lego_blocks/units/aiActivityParserBlock'
import type { VaultFS } from '@/services/lego_blocks/integrations/fsBlock'

const files = new Map<string, { text: string; mtime: number }>()
const dirs = new Set<string>()
const writes: string[] = []
let clock = 1

const fs = {
  read: async (p: string) => {
    const f = files.get(p)
    if (!f) throw new Error(`missing ${p}`)
    return f.text
  },
  write: async (p: string, text: string) => { files.set(p, { text, mtime: clock++ }); writes.push(p) },
  exists: async (p: string) => dirs.has(p) || files.has(p),
  mkdir: async (p: string) => { dirs.add(p) },
  delete: async (p: string) => { files.delete(p) },
  stat: async (p: string) => {
    const f = files.get(p)
    if (!f) throw new Error('missing')
    return { mtime: f.mtime, size: f.text.length, isDirectory: false }
  },
  list: async (dir: string) => ({
    folders: [],
    files: [...files.keys()].filter(p => p.startsWith(`${dir}/`)).map(p => p.slice(dir.length + 1)),
  }),
} as unknown as VaultFS

const s = (path: string, startedIso: string, extra: Partial<ParsedSession> = {}) =>
  ({ path, startedIso, endedIso: startedIso, topic: path, source: 'claude', mtime: 1, ...extra }) as unknown as ParsedSession

function cacheOf(list: ParsedSession[], updatedAt = 100) {
  return { version: 22, updatedAt, sessions: Object.fromEntries(list.map(x => [x.path, x])) }
}

describe('aiActivityCacheStoreBlock', () => {
  beforeEach(() => {
    files.clear(); dirs.clear(); writes.length = 0; clock = 1
    mirror.on = false; mirror.rows.clear(); mirror.wrote.length = 0
    resetAiActivityCacheStoreBlock()
  })

  it('writes one file per month and reads the whole cache back', async () => {
    const all = [s('a', '2026-09-03T10:00:00Z'), s('b', '2026-10-01T10:00:00Z'), s('c', '2026-10-15T10:00:00Z')]
    await writeAiActivityCacheStoreBlock(fs, cacheOf(all), '/vault')
    expect([...files.keys()].sort()).toEqual([
      '.thinking-space/ai-activity-cache/v22.2026-09.json',
      '.thinking-space/ai-activity-cache/v22.2026-10.json',
    ])
    resetAiActivityCacheStoreBlock()
    const back = await readAiActivityCacheStoreBlock(fs, 22, '/vault', true)
    expect(Object.keys(back!.sessions).sort()).toEqual(['a', 'b', 'c'])
  })

  it('rewrites only the month that changed — not on a new timestamp or key order', async () => {
    await writeAiActivityCacheStoreBlock(fs, cacheOf([s('a', '2026-09-03'), s('b', '2026-10-01')]), '/vault')
    writes.length = 0
    // Same content, new updatedAt, different insertion order: nothing to write.
    await writeAiActivityCacheStoreBlock(fs, cacheOf([s('b', '2026-10-01'), s('a', '2026-09-03')], 200), '/vault')
    expect(writes).toEqual([])
    // A session in October changes: only October is rewritten.
    await writeAiActivityCacheStoreBlock(fs, cacheOf([s('a', '2026-09-03'), s('b', '2026-10-01', { topic: 'new' })], 300), '/vault')
    expect(writes).toEqual(['.thinking-space/ai-activity-cache/v22.2026-10.json'])
  })

  it('knows after a start what each month read says: writes nothing that is the same, and a change of one letter', async () => {
    await writeAiActivityCacheStoreBlock(fs, cacheOf([s('a', '2026-09-03', { topic: 'tea → milk' }), s('b', '2026-10-01', { topic: 'one' })]), '/vault')
    resetAiActivityCacheStoreBlock()
    const { sessions } = (await readAiActivityCacheStoreBlock(fs, 22, '/vault', true))!
    writes.length = 0
    await writeAiActivityCacheStoreBlock(fs, { version: 22, updatedAt: 500, sessions }, '/vault')
    expect(writes).toEqual([])
    await writeAiActivityCacheStoreBlock(fs, { version: 22, updatedAt: 600, sessions: { ...sessions, b: { ...sessions.b, topic: 'two' } } }, '/vault')
    expect(writes).toEqual(['.thinking-space/ai-activity-cache/v22.2026-10.json'])
  })

  it('after a start from the device\'s own copy, the first write still writes only the month that changed', async () => {
    mirror.on = true
    await writeAiActivityCacheStoreBlock(fs, cacheOf([s('a', '2026-08-03'), s('b', '2026-09-01'), s('c', '2026-10-01')]), '/vault')
    for (const [topic, wrote] of [['new', 1], ['new', 0], ['newer', 1]] as const) {
      resetAiActivityCacheStoreBlock()
      writes.length = 0
      const read = vi.fn(fs.read)
      const { sessions } = (await readAiActivityCacheStoreBlock({ ...fs, read } as VaultFS, 22, '/vault', true))!
      expect(read).not.toHaveBeenCalled()
      await writeAiActivityCacheStoreBlock(fs, { version: 22, updatedAt: 700, sessions: { ...sessions, c: { ...sessions.c, topic } } }, '/vault')
      expect(writes).toEqual(Array(wrote).fill('.thinking-space/ai-activity-cache/v22.2026-10.json'))
    }
  })

  it('migrates from the legacy single file and leaves it in place', async () => {
    files.set('.thinking-space/ai-activity-cache.json', { text: JSON.stringify(cacheOf([s('old', '2025-01-02')])), mtime: 1 })
    const legacy = await readAiActivityCacheStoreBlock(fs, 22, '/vault', true)
    expect(Object.keys(legacy!.sessions)).toEqual(['old'])
    await writeAiActivityCacheStoreBlock(fs, legacy!, '/vault')
    expect(files.has('.thinking-space/ai-activity-cache/v22.2025-01.json')).toBe(true)
    expect(files.has('.thinking-space/ai-activity-cache.json')).toBe(true)
  })

  it('drops emptied months and other versions, and treats an unreadable month as no cache', async () => {
    files.set('.thinking-space/ai-activity-cache/v21.2026-01.json', { text: '{}', mtime: 1 })
    await writeAiActivityCacheStoreBlock(fs, cacheOf([s('a', '2026-09-03'), s('b', '2026-10-01')]), '/vault')
    await writeAiActivityCacheStoreBlock(fs, cacheOf([s('a', '2026-09-03')]), '/vault')
    expect([...files.keys()]).toEqual(['.thinking-space/ai-activity-cache/v22.2026-09.json'])

    files.set('.thinking-space/ai-activity-cache/v22.2026-09.json', { text: 'not json', mtime: 99 })
    resetAiActivityCacheStoreBlock()
    expect(await readAiActivityCacheStoreBlock(fs, 22, '/vault', true)).toBeNull()
  })

  it('says so when a month cannot be read on a device that cannot parse the sessions again', async () => {
    await writeAiActivityCacheStoreBlock(fs, cacheOf([s('a', '2026-09-03')]), '/vault')
    resetAiActivityCacheStoreBlock()
    const behind = { ...fs, read: async () => { throw new Error('Unknown system error -11') } } as unknown as VaultFS
    await expect(readAiActivityCacheStoreBlock(behind, 22, '/vault', false)).rejects.toThrow('-11')
    expect(await readAiActivityCacheStoreBlock(behind, 22, '/vault', true)).toBeNull()
  })

  it.each([
    ['cannot be listed', { list: async () => { throw new Error('Operation timed out') } }],
    // The phone lists what it cannot reach as empty, and says so only when asked outright.
    ['is listed as empty because it cannot be reached', { list: async () => ({ files: [], folders: [] }), exists: async () => false, isMissing: async () => { throw new Error('Operation timed out') } }],
  ])('says so when the folder %s, there too: that is not "no sessions"', async (_, broken) => {
    await writeAiActivityCacheStoreBlock(fs, cacheOf([s('a', '2026-09-03')]), '/vault')
    resetAiActivityCacheStoreBlock()
    const away = { ...fs, ...broken } as unknown as VaultFS
    await expect(readAiActivityCacheStoreBlock(away, 22, '/vault', false)).rejects.toThrow('timed out')
    expect(await readAiActivityCacheStoreBlock(away, 22, '/vault', true)).toBeNull()
  })

  it('mirrors only the month that changed, and makes no text of the others', async () => {
    mirror.on = true
    const all = [s('a', '2026-08-03'), s('b', '2026-09-01'), s('c', '2026-10-01')]
    await writeAiActivityCacheStoreBlock(fs, cacheOf(all), '/vault')
    mirror.wrote.length = 0
    const texts = vi.spyOn(JSON, 'stringify')
    await writeAiActivityCacheStoreBlock(fs, cacheOf([all[0], all[1], s('c', '2026-10-01', { topic: 'new' })], 200), '/vault')
    expect(texts).toHaveBeenCalledTimes(1)
    texts.mockRestore()
    expect(mirror.wrote).toEqual(['2026-10'])
  })

  describe('kept, and written now and then', () => {
    const october = (topic: string) => cacheOf([s('a', '2026-09-03'), s('b', '2026-10-01', { topic })])
    const topicNow = async () => (await readAiActivityCacheStoreBlock(fs, 22, '', true))!.sessions.b.topic
    let days = 0
    const FILE = '.thinking-space/ai-activity-cache/v22.2026-10.json'

    beforeEach(async () => {
      vi.useFakeTimers()
      vi.setSystemTime(Date.now() + 86_400_000 * ++days)
      mirror.on = true
      await keepAiActivityCacheBlock(fs, october('one'), '')
      writes.length = 0; mirror.wrote.length = 0
      return () => { vi.useRealTimers() }
    })

    it('is read back at once, and written once for all that came meanwhile', async () => {
      for (const topic of ['two', 'three', 'four']) {
        await keepAiActivityCacheBlock(fs, october(topic), '')
        expect(await topicNow()).toBe(topic)
      }
      expect(writes).toEqual([])
      expect(mirror.wrote).toEqual([])
      await vi.advanceTimersByTimeAsync(15 * 60_000)
      expect(writes).toEqual([FILE])
      expect(mirror.wrote).toEqual(['2026-10'])
      expect(files.get(FILE)!.text).toContain('four')
      expect(await topicNow()).toBe('four')
    })

    it('loses nothing by quitting: the next start reads back the same, from the mirror and from the files', async () => {
      await keepAiActivityCacheBlock(fs, october('last'), '')
      for (const run of quitting) await run()
      expect(writes).toEqual([FILE])
      for (const isMirrored of [true, false]) {
        resetAiActivityCacheStoreBlock()
        if (!isMirrored) mirror.rows.clear()
        expect((await readAiActivityCacheStoreBlock(fs, 22, '', true))!.sessions).toEqual(october('last').sessions)
      }
    })

    it('keeps what comes in during a write', async () => {
      await keepAiActivityCacheBlock(fs, october('two'), '')
      let isIn = false
      const slow = { ...fs, write: async (path: string, text: string) => {
        if (!isIn) { isIn = true; await keepAiActivityCacheBlock(fs, october('during'), '') }
        await fs.write(path, text)
      } } as unknown as VaultFS
      await keepAiActivityCacheBlock(slow, october('three'), '')
      await vi.advanceTimersByTimeAsync(15 * 60_000)
      expect(files.get(FILE)!.text).toContain('three')
      expect(await topicNow()).toBe('during')
      await vi.advanceTimersByTimeAsync(15 * 60_000)
      expect(files.get(FILE)!.text).toContain('during')
    })

    it('writes nothing that was forgotten', async () => {
      await keepAiActivityCacheBlock(fs, october('two'), '')
      resetAiActivityCacheStoreBlock()
      await vi.advanceTimersByTimeAsync(60 * 60_000)
      expect(writes).toEqual([])
    })
  })
})
