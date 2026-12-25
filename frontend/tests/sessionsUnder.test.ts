import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { beforeEach, expect, it, vi } from 'vitest'
import { createClaudeSessionTranscriptsBlock } from '../electron/src/lego_blocks/claudeSessionTranscriptsBlock'
import { sessionsUnderBlock, type StartedSessionBlock } from '@/services/lego_blocks/units/sessionsUnderBlock'
import { loadSessionsUnderOrch } from '@/services/orchestrators/sessionsUnderOrch'

const seen = vi.hoisted(() => ({ listed: [] as unknown[], cached: [] as unknown[], loaded: [] as unknown[], load: 0 }))
vi.mock('@/services/lego_blocks/integrations/fsBlock', () => ({ getVaultFS: () => ({}) }))
vi.mock('@/services/lego_blocks/integrations/nativeAiSessionsBlock', () => ({ listNativeAiSessions: async () => seen.listed }))
vi.mock('@/services/lego_blocks/integrations/aiActivityCacheBlock', () => ({ getCachedSnapshot: () => ({ sessions: seen.cached }), loadAiActivity: async () => { seen.load += 1; return { sessions: seen.loaded } } }))

const SINCE = '2026-12-17T22:00:00Z'
const session = (id: string, name: string | null, startedBy: string | null, hour = 23): StartedSessionBlock => ({ id, name, startedBy, startedAt: `2026-12-17T${hour}:00:00Z` })
const ids = (found: Array<{ id: string }>) => found.map(({ id }) => id)

it('finds a session by its name, whoever it started since, and whoever they started', () => {
  const all = [session('deep', 'w-c', 'w-b'), session('lead', 'My Lead', null, 10), session('b', 'w-b', 'my-lead'), session('before', 'w-old', 'my-lead', 21), session('other', 'w-x', 'someone'), session('nameless', null, 'My-Lead')]
  expect(ids(sessionsUnderBlock('my-lead', SINCE, all)).sort()).toEqual(['b', 'deep', 'lead', 'nameless'])
  // Two that name each other end as well.
  expect(ids(sessionsUnderBlock('a', SINCE, [session('1', 'a', 'b'), session('2', 'b', 'a')]))).toEqual(['1', '2'])
})

const ID = (letter: string) => `${letter.repeat(8)}-1111-4111-8111-${letter.repeat(12)}`
const file = (letter: string, minute: number) => ({ source: 'claude', relPath: `x/${ID(letter)}.jsonl`, mtime: Date.parse(SINCE) / 1000 + minute * 60 })
const parsed = (letter: string, more: object, part = '') => ({ path: `native/claude/x/${ID(letter)}.jsonl${part}`, startedIso: '2026-12-17T22:10:00Z', ...more })
beforeEach(() => { seen.load = 0 })

it('takes the last sign of life from the file, and reads again only for one it does not know', async () => {
  seen.listed = [file('a', 5), file('b', 70), file('c', -5)]
  seen.cached = [parsed('a', { sessionName: 'lead' }), parsed('b', { spawnedBy: 'lead', sessionName: 'w-b' }), parsed('b', { startedIso: '2026-12-17T23:00:00Z' }, '#w1'), parsed('c', { spawnedBy: 'lead' })]
  const found = await loadSessionsUnderOrch('lead', SINCE)
  expect(found).toEqual([
    { id: ID('a'), name: 'lead', startedBy: null, startedAt: '2026-12-17T22:10:00Z', lastActiveAt: '2026-12-17T22:05:00.000Z' },
    { id: ID('b'), name: 'w-b', startedBy: 'lead', startedAt: '2026-12-17T22:10:00Z', lastActiveAt: '2026-12-17T23:10:00.000Z' },
  ])
  expect(seen.load).toBe(0)
  seen.listed.push(file('d', 1))
  seen.loaded = [...seen.cached, parsed('d', { spawnedBy: 'w-b' })]
  expect(ids((await loadSessionsUnderOrch('lead', SINCE))!)).toContain(ID('d'))
  expect(seen.load).toBe(1)
  seen.listed = []
  expect(await loadSessionsUnderOrch('lead', SINCE)).toBeNull()
})

it('reads once for a transcript that is no session, and again when it was written to', async () => {
  const look = () => loadSessionsUnderOrch('lead', SINCE)
  seen.listed = [file('a', 5), file('e', 6)]
  seen.cached = [parsed('a', { sessionName: 'lead' })]
  // Read a moment ago: the same comes back, which says nothing about the new one, so it is asked for again.
  seen.loaded = seen.cached
  await look(); await look()
  expect(seen.load).toBe(2)
  seen.loaded = [...seen.cached]
  await look()
  seen.cached = seen.loaded
  await look(); await look()
  // Another night, begun later, does not know of it and does not make this one forget.
  await loadSessionsUnderOrch('lead', '2026-12-17T22:06:30Z'); await look()
  expect(seen.load).toBe(3)
  seen.listed = [file('a', 9), file('e', 8)]
  seen.loaded = [...seen.cached, parsed('e', { spawnedBy: 'lead' })]
  expect(ids((await look())!)).toEqual([ID('a'), ID('e')])
  expect(seen.load).toBe(4)
})

it('reads who wrote something since a moment out of the transcripts themselves', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'transcripts-'))
  try {
    fs.mkdirSync(path.join(root, 'x'))
    const write = (name: string, lines: object[], at: string) => {
      fs.writeFileSync(path.join(root, 'x', name), lines.map(line => JSON.stringify(line)).join('\n'))
      fs.utimesSync(path.join(root, 'x', name), new Date(at), new Date(at))
    }
    const lines = [{ type: 'custom-title', customTitle: 'w-b', sessionId: ID('b') }, { type: 'user', message: { role: 'user', content: '[spawned-by: lead via sessions.sh]\nRead the brief' }, timestamp: '2026-12-17T22:10:00Z' }]
    write(`${ID('b')}.jsonl`, lines, '2026-12-17T23:00:00Z')
    write(`${ID('c')}.jsonl`, lines, '2026-12-17T21:00:00Z')
    write('notes.jsonl', lines, '2026-12-17T23:00:00Z')
    expect(await createClaudeSessionTranscriptsBlock(() => root).writtenSince(Date.parse(SINCE))).toEqual([{ id: ID('b'), name: 'w-b', startedBy: 'lead', startedAt: '2026-12-17T22:10:00Z' }])
    expect(await createClaudeSessionTranscriptsBlock(() => path.join(root, 'none')).writtenSince(0)).toEqual([])
  } finally { fs.rmSync(root, { recursive: true }) }
})
