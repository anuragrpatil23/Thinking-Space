import 'fake-indexeddb/auto'
import { expect, it, vi } from 'vitest'
import type { VaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { keepReadingDaysBlock, READING_DAYS_KEPT, readKeptReadingDaysBlock } from '@/services/lego_blocks/integrations/aiActivitySnapshotStoreBlock'
import { loadThinkingspaceReadingSessions, readingDayKeyBlock, resetReadingDayCacheBlock } from '@/services/lego_blocks/integrations/thinkingspaceReadingBlock'

const DIR = 'ai-activity/raw-sessions/thinkingspace/reading'
const files = new Map<string, string>()
const failing = new Set<string>()
let read: string[] = []
let folderAway = false
const fs = {
  exists: async () => true,
  list: async () => {
    if (folderAway) throw new Error('Operation timed out')
    return { files: [...files.keys()], folders: [] }
  },
  listFileStats: async () => [...files].map(([name, text]) => ({ name, mtimeMs: 1, size: text.length })),
  read: async (path: string) => {
    const name = path.slice(DIR.length + 1)
    read.push(name)
    if (failing.has(name)) throw new Error('Operation timed out')
    return files.get(name)
  },
} as unknown as VaultFS

const line = (at: number) => `${JSON.stringify({ key: `reading-md|a.md|${at}`, source: 'reading-md', filePath: 'a.md', title: 'a', method: 'measured', startMs: at, endMs: at + 2_400_000, activeMs: 1_500_000, recordedAt: at })}\n`
const noon = (day: number) => new Date(2026, 6, day, 12).getTime()

/** The app opened anew: how many sittings it shows, and which files it read for them. */
async function start() {
  resetReadingDayCacheBlock()
  read = []
  const { length } = await loadThinkingspaceReadingSessions(fs)
  return { shown: length, read }
}

it('a start reads only today and the days that changed, and keeps a day that cannot be read', async () => {
  const today = `${readingDayKeyBlock(Date.now())}.abc123.jsonl`
  files.set('2026-07-01.abc123.jsonl', line(noon(1)))
  files.set('2026-07-02.abc123.jsonl', line(noon(2)))
  files.set(today, line(Date.now() - 3_600_000))
  expect((await start()).shown).toBe(3)
  await vi.waitFor(async () => expect(await readKeptReadingDaysBlock('')).toHaveLength(2))
  expect(await start()).toEqual({ shown: 3, read: [today] })

  files.set('2026-07-02.abc123.jsonl', line(noon(2)) + line(noon(2) + 7_200_000))
  failing.add('2026-07-02.abc123.jsonl')
  expect(await start()).toEqual({ shown: 3, read: ['2026-07-02.abc123.jsonl', today] })
  failing.clear()
  expect(await start()).toEqual({ shown: 4, read: ['2026-07-02.abc123.jsonl', today] })
  await vi.waitFor(async () => expect((await readKeptReadingDaysBlock('')).flatMap(day => day.records)).toHaveLength(3))

  folderAway = true
  expect(await start()).toEqual({ shown: 3, read: [] })
  folderAway = false

  expect(await readKeptReadingDaysBlock('/another')).toEqual([])
  const names = Array.from({ length: READING_DAYS_KEPT + 5 }, (_, i) => `${readingDayKeyBlock(noon(1) - i * 86_400_000)}.abc123.jsonl`)
  await keepReadingDaysBlock('', names.map(name => ({ name, stamp: '1 1', records: [] })), names)
  const kept = (await readKeptReadingDaysBlock('')).map(day => day.name)
  expect(kept).toHaveLength(READING_DAYS_KEPT)
  expect(kept).toContain(names[0])
  expect(kept).not.toContain(names[names.length - 1])
})
