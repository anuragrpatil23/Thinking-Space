import { expect, it, vi } from 'vitest'
import { sittingsChainOrch } from '@/services/orchestrators/namedSessionsOrch'
import { sessionIdOf } from '@/services/lego_blocks/units/nativeAiSessionParserBlock'
import type { ParsedSession } from '@/services/lego_blocks/units/aiActivityParserBlock'

const session = (name: string, day: string, touchedPaths: string[]) => ({
  path: `native/claude-code/p/${name}.jsonl`, source: 'claude-code', project: 'p', topic: name, userMsgCount: 2, startedIso: `${day}T08:00:00Z`, endedIso: `${day}T09:00:00Z`, activeDurationMs: 1000, touchedPaths,
}) as unknown as ParsedSession
const late = session('late', '2026-12-02', ['/v/b.md', '/v/a.md'])
const early = session('early', '2026-12-01', ['/v/a.md'])
/** Beside the late one: begun before it, ended after it. */
const long = { ...session('long', '2026-12-02', []), startedIso: '2026-12-02T07:00:00Z', endedIso: '2026-12-02T12:00:00Z' }
vi.mock('@/services/lego_blocks/integrations/aiActivityCacheBlock', async original => ({ ...await original<object>(), getCachedSnapshot: () => ({ sessions: [late, early, long] }) }))

it('reads several sittings as one, the earliest first, by their path or their id in the records', () => {
  const chain = sittingsChainOrch([late.path, sessionIdOf(early), 'gone'], 'What they share')
  expect(chain).toMatchObject({ topic: 'What they share', sessions: [early, late], startedIso: early.startedIso, endedIso: late.endedIso, msgCount: 4, activeDurationMs: 2000, touchedPaths: ['/v/a.md', '/v/b.md'] })
  expect(sittingsChainOrch([late.path])?.topic).toBe('late')
  expect(sittingsChainOrch([late.path, long.path])?.endedIso).toBe(long.endedIso)
  expect(sittingsChainOrch(['gone'])).toBeNull()
})
