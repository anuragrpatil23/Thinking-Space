import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getProjectSessionDigestBlock, listProjectSessionDigestsBlock, moveProjectSessionDigestBlock, patchSessionUndertakingBlock, putProjectSessionDigestBlock } from '@/services/lego_blocks/integrations/aiActivitySessionDigestStoreBlock'

const RECORD = (title: string) => `---
schemaVersion: 1
projectId: P
sessionId: s1
path: a.jsonl
date: "2026-12-20"
source: claude-code
startedIso: "2026-12-20T10:00:00.000Z"
endedIso: "2026-12-20T11:00:00.000Z"
hadClear: false
msgCount: 3
durationMs: 3600000
activeDurationMs: 3600000
model: test
generator: local
inputHash: h
generatedAt: "2026-12-20T11:05:00.000Z"
title: ${title}
---

# ${title}

1. Something.
`
const PATH = 'ai-activity/sessions/P/s1.md'
const files = new Map<string, { text: string; mtimeMs: number }>()
const read = vi.fn(async (path: string) => {
  const file = files.get(path)
  if (!file) throw new Error(`ENOENT: no such file or directory, open '${path}'`)
  return file.text
})
const fs = {
  read,
  write: async (path: string, text: string) => { files.set(path, { text, mtimeMs: files.get(path)?.mtimeMs ?? 0 }) },
  exists: async (path: string) => files.has(path),
  mkdir: async () => undefined,
  list: async () => ({ files: [...files.keys()], folders: [] }),
  listFileStats: async () => [...files].map(([path, { text, mtimeMs }]) => ({ name: path.split('/').pop()!, mtimeMs, size: text.length })),
}
vi.mock('@/services/lego_blocks/integrations/fsBlock', async original => ({ ...await original<object>(), getVaultFS: () => fs }))

const cache = new Map<string, string>()
vi.mock('@/services/lego_blocks/integrations/intelligence/intelligenceCacheBlock', () => ({
  intelligenceCacheAvailableBlock: () => true,
  readIntelligenceCacheBlock: async (_task: string, key: string) => (cache.has(key) ? { valueJson: cache.get(key) } : null),
  writeIntelligenceCacheBlock: async ({ cacheKey, valueJson }: { cacheKey: string; valueJson: string }) => { cache.set(cacheKey, valueJson) },
}))
vi.mock('@/services/lego_blocks/units/vaultWritePrefsBlock', async original => ({ ...await original<object>(), getVaultWriteAiActivityEnabled: async () => true }))

beforeEach(() => { files.clear(); cache.clear(); read.mockClear() })

it('reads a record once, and again when its file or this app changed it', async () => {
  const titles = async () => (await listProjectSessionDigestsBlock('P')).map(({ title, undertaking }) => [title, undertaking.join()])
  files.set(PATH, { text: RECORD('One'), mtimeMs: 1 })
  expect(await titles()).toEqual([['One', '']])
  await titles()
  expect(read).toHaveBeenCalledTimes(1)
  files.set(PATH, { text: RECORD('Two'), mtimeMs: 2 })
  expect(await titles()).toEqual([['Two', '']])
  // Its own writing keeps the same time here, as two writes within one tick would.
  await patchSessionUndertakingBlock('P', 's1', ['a'])
  expect(await titles()).toEqual([['Two', 'a']])
})

it('goes by the file, which another device can have changed, and not by this one\'s older copy', async () => {
  files.set(PATH, { text: RECORD('One'), mtimeMs: 1 })
  const older = (await getProjectSessionDigestBlock('P', 's1'))!
  // Another device wrote it anew and put it under a line.
  files.set(PATH, { text: RECORD('Two').replace('title: Two', 'title: Two\nundertaking:\n  - theirs'), mtimeMs: 2 })
  await putProjectSessionDigestBlock({ ...older, title: 'Three' })
  expect((await listProjectSessionDigestsBlock('P'))[0]).toMatchObject({ title: 'Three', undertaking: ['theirs'] })
  files.set(PATH, { text: RECORD('Four'), mtimeMs: 3 })
  await patchSessionUndertakingBlock('P', 's1', ['mine'])
  expect((await listProjectSessionDigestsBlock('P'))[0]).toMatchObject({ title: 'Four', undertaking: ['mine'] })
})

it('does not keep what it read from before a change that came while it was reading', async () => {
  files.set(PATH, { text: RECORD('One'), mtimeMs: 1 })
  read.mockImplementationOnce(async (path) => { const { text } = files.get(path)!; await patchSessionUndertakingBlock('P', 's1', ['a']); return text })
  await listProjectSessionDigestsBlock('P')
  expect((await listProjectSessionDigestsBlock('P'))[0].undertaking).toEqual(['a'])
})

it('says so when a change could not be written', async () => {
  files.set(PATH, { text: RECORD('One'), mtimeMs: 1 })
  vi.spyOn(fs, 'write').mockRejectedValueOnce(new Error('The disk is full'))
  await expect(patchSessionUndertakingBlock('P', 's1', ['a'])).rejects.toThrow('The disk is full')
})

it('writes over no record that is there and cannot be read', async () => {
  const filed = RECORD('One').replace('title: One', 'title: One\nundertaking:\n  - theirs')
  files.set(PATH, { text: filed, mtimeMs: 1 })
  const older = { ...(await getProjectSessionDigestBlock('P', 's1'))!, undertaking: [] }
  read.mockRejectedValueOnce(new Error('not downloaded'))
  await putProjectSessionDigestBlock({ ...older, title: 'Two' })
  expect(files.get(PATH)!.text).toBe(filed)
  read.mockRejectedValueOnce(new Error('not downloaded'))
  await expect(patchSessionUndertakingBlock('P', 's1', ['mine'])).rejects.toThrow('not downloaded')
  expect(files.get(PATH)!.text).toBe(filed)
})

describe('a session moved to another project', () => {
  const THERE = 'ai-activity/sessions/Q/s1.md'
  const trashed: string[] = []
  const toTrash = async (path: string) => { trashed.push(path); files.delete(path) }
  const move = (to = 'Q') => moveProjectSessionDigestBlock('P', 's1', to, toTrash)
  const underLine = (title: string, line: string) => RECORD(title).replace(`title: ${title}`, `title: ${title}\nundertaking:\n  - ${line}`)
  beforeEach(() => { trashed.length = 0; files.set(PATH, { text: underLine('One', 'a'), mtimeMs: 1 }) })

  it('is one record in one place, with its line', async () => {
    await getProjectSessionDigestBlock('P', 's1')
    await move()
    expect([...files.keys()]).toEqual([THERE])
    expect(trashed).toEqual([PATH])
    expect(await getProjectSessionDigestBlock('Q', 's1')).toMatchObject({ projectId: 'Q', title: 'One', undertaking: ['a'] })
    // This device's own copy would otherwise write the old one again.
    expect(await getProjectSessionDigestBlock('P', 's1')).toBeNull()
  })

  it('keeps the lines of a record that was there already, as after a move that was cut short', async () => {
    files.set(THERE, { text: underLine('One', 'b').replace('projectId: P', 'projectId: Q'), mtimeMs: 1 })
    await move()
    expect((await getProjectSessionDigestBlock('Q', 's1'))?.undertaking).toEqual(['b', 'a'])
  })

  it('leaves the old one when the new one cannot be read back', async () => {
    const { write } = fs
    fs.write = async (path, text) => { if (path !== THERE) await write(path, text) }
    await expect(move()).rejects.toThrow()
    fs.write = write
    expect(trashed).toEqual([])
    expect(files.has(PATH)).toBe(true)
  })

  it('leaves the old one when it was changed meanwhile, and never takes away the only one', async () => {
    const { write } = fs
    fs.write = async (path, text) => { await write(path, text); files.set(PATH, { text: underLine('One', 'theirs'), mtimeMs: 2 }) }
    await expect(move()).rejects.toThrow(/changed/)
    fs.write = write
    await expect(move('P')).rejects.toThrow(/already/)
    expect(trashed).toEqual([])
    expect(files.has(PATH)).toBe(true)
  })
})
