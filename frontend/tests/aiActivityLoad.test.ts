import 'fake-indexeddb/auto'
import { beforeEach, expect, it, vi } from 'vitest'
import type { ParsedSession } from '@/services/lego_blocks/units/aiActivityParserBlock'

// Putting the sources of AI activity together: what is read again, what is kept, and which of two records of one session stays.

const from = vi.hoisted(() => ({ native: true, cannotList: false, entries: [] as unknown[], parsed: {} as Record<string, unknown[]>, cache: {} as Record<string, unknown>, history: '', fromHistory: [] as unknown[], manual: [] as unknown[], keep: vi.fn(), parse: vi.fn() }))
vi.mock('@/services/lego_blocks/integrations/nativeAiSessionsBlock', () => ({
  nativeAiSourcesAvailable: () => from.native, listNativeAiSessions: async () => { if (from.cannotList) throw new Error('no answer'); return (from.native ? from.entries : []) }, readClaudeHistory: async () => from.history,
  loadAndParseNativeAiSession: async (entry: { relPath: string }) => { from.parse(entry.relPath); return from.parsed[entry.relPath] ?? [] },
  runNativeSessionReads: async (entries: unknown[], read: (entry: unknown) => Promise<unknown>) => { const out = []; for (const entry of entries) out.push(await read(entry)); return out },
}))
vi.mock('@/services/lego_blocks/units/aiActivityParserBlock', async original => ({ ...await original<object>(), parseVaultSessionsBlock: ({ path }: { path: string }) => from.parsed[path] ?? [] }))
vi.mock('@/services/lego_blocks/units/claudeHistoryParserBlock', () => ({ parseClaudeHistoryBlock: () => from.fromHistory }))
vi.mock('@/services/lego_blocks/integrations/aiActivityCacheStoreBlock', () => ({ readAiActivityCacheStoreBlock: async () => ({ version: 25, sessions: from.cache, updatedAt: 0 }), keepAiActivityCacheBlock: from.keep, resetAiActivityCacheStoreBlock: () => {} }))
vi.mock('@/services/lego_blocks/integrations/aiActivitySnapshotStoreBlock', () => ({ readPersistedAiActivitySnapshotBlock: async () => null, writePersistedAiActivitySnapshotBlock: async () => {}, clearPersistedAiActivitySnapshotBlock: async () => {} }))
vi.mock('@/services/lego_blocks/integrations/memorizedReadingBlock', () => ({ loadMemorizedSessions: async () => { throw new Error('no index') } }))
vi.mock('@/services/lego_blocks/integrations/thinkingspaceReadingBlock', () => ({ loadThinkingspaceReadingSessions: async () => [] }))
vi.mock('@/services/lego_blocks/integrations/manualSessionBlock', () => ({ loadManualSessions: async () => from.manual }))
const { clearAiActivitySnapshot, loadAiActivity } = await import('@/services/lego_blocks/integrations/aiActivityCacheBlock')

const ID = (c: string) => `${c.repeat(8)}-1111-4111-8111-111111111111`
const row = (path: string, sessionId: string, over: Partial<ParsedSession> = {}) => ({ path, sessionId, source: 'claude-code', mtime: 5, startedIso: '2026-01-02T00:00:00Z', endedIso: '2026-01-02T01:00:00Z', userMsgCount: 1, limitReadings: [], aiTitle: null, spendSeries: [], openingPrompt: null, ...over }) as unknown as ParsedSession
const native = (relPath: string, mtime = 5) => ({ source: 'claude', relPath, mtime })
let files: Array<{ path: string; mtime: number }> = []
const fs = { walkFolder: async (folder: string) => files.filter(file => file.path.startsWith(folder)), read: async () => 'text' } as never
const load = async () => (await loadAiActivity(fs, { force: true })).sessions.map(session => session.path)
const kept = () => Object.keys((from.keep.mock.lastCall!.find(given => given?.sessions) as { sessions: object }).sessions).sort()

beforeEach(() => { Object.assign(from, { native: true, cannotList: false, entries: [], parsed: {}, cache: {}, history: '', fromHistory: [], manual: [] }); files = []; vi.clearAllMocks() })

it('reads again only what changed, with every sitting of an unchanged file, and lets go of what is gone', async () => {
  const same = 'native/claude/a.jsonl', changed = 'native/claude/b.jsonl'
  from.cache = Object.fromEntries([row(same, ID('a')), row(`${same}#w1`, `${ID('a')}::w1`), row(changed, ID('b')), row('native/claude/gone.jsonl', ID('c'))].map(one => [one.path, one]))
  from.entries = [native('a.jsonl'), native('b.jsonl', 9)]
  from.parsed = { 'b.jsonl': [row(changed, ID('b'), { mtime: 9, startedIso: '2026-01-01T00:00:00Z' })] }
  expect(await load()).toEqual([changed, same, `${same}#w1`])
  expect(from.parse.mock.calls).toEqual([['b.jsonl']])
  expect(kept()).toEqual([same, `${same}#w1`, changed])
})

it('reads a Claude file again when a field it now needs was never written; keeps the old rows if that fails', async () => {
  const path = 'native/claude/a.jsonl'
  from.cache = { [path]: row(path, ID('a'), { aiTitle: undefined }) }
  from.entries = [native('a.jsonl')]
  expect(await load()).toEqual([path])
  expect(from.parse).toHaveBeenCalledTimes(1)
})

it('where transcripts cannot be read, carries them through and writes nothing', async () => {
  from.native = false
  from.cache = Object.fromEntries([row('native/claude/a.jsonl', ID('a')), row('history/x', ID('d'))].map(one => [one.path, one]))
  expect((await load()).sort()).toEqual(['history/x', 'native/claude/a.jsonl'])
  expect(from.keep).not.toHaveBeenCalled()
})

it('a list of transcripts that fails takes no session away, here or on the phone', async () => {
  from.cannotList = true
  from.cache = { 'native/claude/a.jsonl': row('native/claude/a.jsonl', ID('a')) }
  expect(await load()).toEqual(['native/claude/a.jsonl'])
  expect(from.keep).not.toHaveBeenCalled()
})

it('one session is one record: the transcript over its copy in the vault, anything over the prompt log', async () => {
  const folder = 'ai-activity/raw-sessions/claude-code/'
  files = [{ path: `${folder}copy.md`, mtime: 5 }, { path: `${folder}own.md`, mtime: 5 }, { path: 'Garden/other.md', mtime: 5 }]
  from.parsed = { [`${folder}copy.md`]: [row(`${folder}copy.md`, 'aaaaaaaa', { userMsgCount: 9 })], [`${folder}own.md`]: [row(`${folder}own.md`, 'eeeeeeee')], 'a.jsonl': [row('native/claude/a.jsonl', ID('a'))] }
  from.entries = [native('a.jsonl')]
  from.history = 'log'
  from.fromHistory = [row('history/a', ID('a')), row('history/e', ID('e')), row('history/f', ID('f'))]
  from.manual = [row('manual/1', 'm1', { source: 'manual' as never })]
  expect((await load()).sort()).toEqual([`${folder}own.md`, 'history/f', 'manual/1', 'native/claude/a.jsonl'])
  expect(kept()).toContain('history/a')
})

it('a load under way when the sources change is not what is shown after it', async () => {
  const path = 'native/claude/old.jsonl'
  from.parsed = { 'old.jsonl': [row(path, ID('a'))], 'new.jsonl': [row('native/claude/new.jsonl', ID('b'))] }
  from.entries = [native('old.jsonl')]
  clearAiActivitySnapshot()
  let go = () => {}
  const held = new Promise<void>(resolve => { go = resolve })
  const slow = { ...(fs as object), walkFolder: async () => { await held; return [] } } as never
  const under = loadAiActivity(slow)
  await new Promise(resolve => setTimeout(resolve, 20)) // it has listed the old folder
  clearAiActivitySnapshot()
  from.entries = [native('new.jsonl')]
  go()
  const paths = (result: { sessions: ParsedSession[] }) => result.sessions.map(session => session.path)
  expect(paths(await under)).toEqual(['native/claude/new.jsonl'])
  expect(paths(await loadAiActivity(fs))).toEqual(['native/claude/new.jsonl'])
})
