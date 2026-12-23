import { expect, it, vi } from 'vitest'

const session = (id: string) => ({ path: `native/claude/-x/${id}.jsonl`, source: 'claude-code', project: 'garden', topic: 'first words', startedIso: '2026-03-01T10:00:00Z', endedIso: '2026-03-01T11:00:00Z', activeDurationMs: 60_000 })
const [A, B, C] = ['a', 'b', 'c'].map(letter => `${letter.repeat(8)}-1111-4111-8111-111111111111`)
const titles: Record<string, string> = { [A]: 'A pump for the north bed', [B]: '(empty session)' }
vi.mock('@/services/lego_blocks/integrations/fsBlock', () => ({ getVaultFS: () => ({}) }))
vi.mock('@/services/lego_blocks/integrations/aiActivityCacheBlock', () => ({ getCachedSnapshot: () => null, loadAiActivity: async () => ({ sessions: [A, B, C].map(session) }) }))
vi.mock('@/services/lego_blocks/integrations/aiActivitySessionDigestStoreBlock', () => ({ getProjectSessionDigestBlock: async (_: string, id: string) => (titles[id] ? { title: titles[id], summary: ' Chose the small one.\n', startedIso: '2026-03-01T10:00:00Z' } : null) }))
import { sessionSummaryOrch } from '@/services/orchestrators/namedSessionsOrch'

it('gives a session its stored title and summary, by its id or its path, and nothing where none was made', async () => {
  const known = { title: 'A pump for the north bed', summary: 'Chose the small one.', startedIso: '2026-03-01T10:00:00Z', activeMs: 60_000, claudeId: A }
  expect(await sessionSummaryOrch(A)).toEqual(known)
  expect(await sessionSummaryOrch(`native/claude/-x/${A}.jsonl`)).toEqual(known)
  for (const id of [B, C, 'nobody']) expect(await sessionSummaryOrch(id)).toBeNull()
})
