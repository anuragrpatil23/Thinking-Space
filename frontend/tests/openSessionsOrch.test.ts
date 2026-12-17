import { afterEach, describe, expect, it, vi } from 'vitest'

const A = 'aaaaaaaa-1111-4111-8111-111111111111'
const B = 'bbbbbbbb-2222-4222-8222-222222222222'
const C = 'cccccccc-3333-4333-8333-333333333333'
const sitting = (path: string, topic: string, ended: string, more = {}) => ({ path: `native/claude/${path}`, source: 'claude', project: 'learn-ai', topic, startedIso: ended, endedIso: ended, ...more })
const sessions = [
  sitting(`-x/${A}.jsonl`, 'first words about scaling', '2026-12-10T10:00:00Z', { sessionName: 'tutor' }),
  sitting(`-x/${A}.jsonl#w1`, 'later words about scaling', '2026-12-12T10:00:00Z', { sessionName: 'tutor' }),
  sitting(`-x/${B}.jsonl`, 'why scaling works', '2026-12-13T10:00:00Z'),
  sitting(`-x/${B}/subagents/${C}.jsonl`, 'scaling helper', '2026-12-14T10:00:00Z'),
  sitting(`-y/${B.replace('b', 'e')}.jsonl`, 'in a tree', '2026-12-15T10:00:00Z', { project: 'w-ui', cwd: '/code/Thinking-Space/.claude/worktrees/w-ui' }),
  sitting(`-x/${C}.jsonl`, 'scaling, transcript gone', '2026-12-14T10:00:00Z', { reconstructed: true }),
]
vi.mock('@/services/lego_blocks/integrations/fsBlock', () => ({ getVaultFS: () => ({}) }))
vi.mock('@/services/lego_blocks/integrations/aiActivityCacheBlock', () => ({ getCachedSnapshot: () => ({ sessions }), loadAiActivity: async () => ({ sessions }) }))
vi.mock('@/services/lego_blocks/integrations/aiActivitySessionDigestStoreBlock', () => ({ getProjectSessionDigestBlock: async () => null }))

import { setCachedProjectNamesBlock, setCachedProjectRegistryBlock } from '@/services/lego_blocks/units/projectRegistryBlock'
import { loadOpenSessionsOrch, searchClosedSessionsOrch, showSessionOrch } from '@/services/orchestrators/openSessionsOrch'

afterEach(() => { vi.unstubAllGlobals() })

describe('sessions open and closed', () => {
  it('finds each closed session once, at its latest, and only ones that can be resumed', async () => {
    expect((await searchClosedSessionsOrch('SCALING words', new Set())).map(({ id, title, lastActiveAt }) => [id, title, lastActiveAt])).toEqual([[A, 'tutor', '2026-12-12T10:00:00Z']])
    expect((await searchClosedSessionsOrch('scaling', new Set())).map(({ id }) => id)).toEqual([B, A])
    expect((await searchClosedSessionsOrch('scaling', new Set([B]))).map(({ id }) => id)).toEqual([A])
    expect(await searchClosedSessionsOrch('  ', new Set())).toEqual([])
  })

  it('says of an open one its project and what it is about, known or not', async () => {
    const open = (id: string, folder: string) => ({ id, name: 'n', isNamed: true, folder, state: 'quiet', waitingFor: null, since: null, isBackground: false })
    vi.stubGlobal('window', { electronAPI: { claudeSessionsList: async () => ({ ok: true, value: [open(A, '/x'), open(C.replace('c', 'd'), '/work/garden')] }) } })
    expect((await loadOpenSessionsOrch()).map(({ projectLabel, about }) => [projectLabel, about])).toEqual([['learn-ai', 'later words about scaling'], ['garden', null]])
  })

  it('counts a worktree as its repository\'s project', async () => {
    setCachedProjectRegistryBlock([{ project: 'thinking-space', paths: ['/code/Thinking-Space'] }])
    setCachedProjectNamesBlock({ 'thinking-space': 'Thinking Space' })
    const open = (folder: string, worktreeOf: string | null = null, id = A.replace('a', 'f')) => ({ id, name: 'n', isNamed: true, folder, worktreeOf, state: 'quiet', waitingFor: null, since: null, isBackground: false })
    vi.stubGlobal('window', { electronAPI: { claudeSessionsList: async () => ({ ok: true, value: [
      open('/code/Thinking-Space/.claude/worktrees/w-ui', null, B.replace('b', 'e')),
      open('/elsewhere/tree', '/code/Thinking-Space'),
      open('/code/garden/.claude/worktrees/roses/src'),
      open('/elsewhere/tree', '/code/garden'),
      open('/code/garden'),
    ] }) } })
    try {
      expect((await loadOpenSessionsOrch()).map(session => session.projectLabel)).toEqual(['Thinking Space', 'Thinking Space', 'garden', 'garden', 'garden'])
      expect((await searchClosedSessionsOrch('thinking tree', new Set())).map(session => session.projectLabel)).toEqual(['Thinking Space'])
    } finally {
      setCachedProjectRegistryBlock([])
      setCachedProjectNamesBlock({})
    }
  })

  it('passes on the app\'s own plain words when one cannot be shown', async () => {
    vi.stubGlobal('window', { electronAPI: { claudeSessionsShow: async () => ({ ok: false, message: 'iTerm is not installed on this Mac.' }) } })
    await expect(showSessionOrch(A)).rejects.toThrow('iTerm is not installed on this Mac.')
    vi.stubGlobal('window', {})
    await expect(showSessionOrch(A)).rejects.toThrow('desktop app only')
  })
})
