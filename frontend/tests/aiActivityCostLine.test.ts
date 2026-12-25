import { describe, expect, it } from 'vitest'
import { costLineBlock } from '@/components/lego_blocks/units/aiActivityCostLineBlock'
import type { ActivityChain } from '@/services/lego_blocks/units/aiActivityParserBlock'
import { sessionIdOf } from '@/services/lego_blocks/units/nativeAiSessionParserBlock'

// The line under the title of AI activity, on made-up sessions.

const session = (id: string, source: string, model: string) => ({ path: `native/${source}/${id}.jsonl`, sessionId: id, source, project: 'Garden', model, tokens: { input: 1_000_000, output: 0, cacheRead: 0, cacheCreation: 0 } })
const chain = (hour: number, actor: 'me' | 'agent', ...sessions: ReturnType<typeof session>[]) =>
  ({ project: 'Garden', actor, startedIso: `2026-01-02T0${hour}:00:00Z`, endedIso: `2026-01-02T0${hour}:30:00Z`, activeDurationMs: 1_800_000, sessions: sessions.map(of => ({ ...of, startedIso: `2026-01-02T0${hour}:00:00Z`, endedIso: `2026-01-02T0${hour}:30:00Z`, activeDurationMs: 1_800_000 })) }) as unknown as ActivityChain
const one = session('a', 'claude-code', 'claude-opus-4-5')
const two = session('b', 'codex', 'a-model-nobody-knows')
const idOf = (of: typeof one) => sessionIdOf(of as never)
const shares = new Map([[idOf(one), { sessionPct: 10, weeklyPct: 12.4, approx: false }], [idOf(two), { sessionPct: 1, weeklyPct: 3, approx: false }]])
const line = (over: Partial<Parameters<typeof costLineBlock>[0]> = {}) => costLineBlock({ chains: [chain(1, 'me', one)], limitShares: shares, dayCount: 7, isBoth: false, ...over })
const words = (over?: Parameters<typeof line>[0]) => line(over).map(({ text }) => text)

describe('what the days on show cost', () => {
  it('is hours, sessions, dollars and the share of the weekly limit', () => {
    expect(words()).toEqual(['30m', '1 session', 'about $5.00', "12% of Claude's weekly limit"])
    expect(line()[2].title).toContain('At list prices')
  })

  it('says a floor where a model has no price, and never adds the shares of two accounts', () => {
    expect(words({ chains: [chain(1, 'me', one), chain(3, 'me', two)] })).toEqual(['1h', '2 sessions', 'at least $5.00', "12% of Claude's weekly limit", "3% of Codex's weekly limit"])
  })

  it('leaves out what is not known: no price, no meter, more than a week', () => {
    expect(words({ chains: [chain(1, 'me', two)], limitShares: new Map() })).toEqual(['30m', '1 session'])
    expect(words({ dayCount: 30 })).toEqual(['30m', '1 session', 'about $5.00'])
    expect(words({ chains: [] })).toEqual([])
  })

  it('says the person\'s time and the agents\' side by side', () => {
    expect(words({ chains: [chain(1, 'me', one), chain(1, 'agent', two)], isBoth: true })[0]).toBe('you 30m, agents 30m')
    expect(words({ isBoth: true })[0]).toBe('you 30m')
  })
})
