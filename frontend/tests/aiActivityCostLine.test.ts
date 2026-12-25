import { describe, expect, it } from 'vitest'
import { costLineBlock, limitUseBlock } from '@/components/lego_blocks/units/aiActivityCostLineBlock'
import type { ActivityChain } from '@/services/lego_blocks/units/aiActivityParserBlock'
import { buildPlanUsageDaysBlock } from '@/services/lego_blocks/units/aiPlanUsageHistoryBlock'

// The line under the title of AI activity, on made-up sessions.

const session = (id: string, source: string, model: string) => ({ path: `native/${source}/${id}.jsonl`, sessionId: id, source, project: 'Garden', model, tokens: { input: 1_000_000, output: 0, cacheRead: 0, cacheCreation: 0 } })
const chain = (hour: number, actor: 'me' | 'agent', ...sessions: ReturnType<typeof session>[]) =>
  ({ project: 'Garden', actor, startedIso: `2026-01-02T0${hour}:00:00Z`, endedIso: `2026-01-02T0${hour}:30:00Z`, activeDurationMs: 1_800_000, sessions: sessions.map(of => ({ ...of, startedIso: `2026-01-02T0${hour}:00:00Z`, endedIso: `2026-01-02T0${hour}:30:00Z`, activeDurationMs: 1_800_000 })) }) as unknown as ActivityChain
const one = session('a', 'claude-code', 'claude-opus-4-5')
const two = session('b', 'codex', 'a-model-nobody-knows')
const CLAUDE = { name: 'Claude', you: 12.4, agents: 0, elsewhere: 0 }
const CODEX = { name: 'Codex', you: 3, agents: 0, elsewhere: 0 }
const line = (over: Partial<Parameters<typeof costLineBlock>[0]> = {}) => costLineBlock({ chains: [chain(1, 'me', one)], limits: [CLAUDE], dayCount: 7, isBoth: false, ...over })
const words = (over?: Parameters<typeof line>[0]) => line(over).map(({ text }) => text)

describe('what the days on show cost', () => {
  it('is hours, sessions, dollars and the share of the weekly limit', () => {
    expect(words()).toEqual(['30m', '1 session', 'about $5.00', "12% of Claude's weekly limit, all yours"])
    expect(line()[2].title).toContain('At list prices')
  })

  it('says a floor where a model has no price, and never adds the shares of two accounts', () => {
    expect(words({ chains: [chain(1, 'me', one), chain(3, 'me', two)], limits: [CLAUDE, CODEX] })).toEqual(['1h', '2 sessions', 'at least $5.00', "12% of Claude's weekly limit, all yours", "3% of Codex's weekly limit, all yours"])
  })

  it('leaves out what is not known: no price, no meter, more than a week', () => {
    expect(words({ chains: [chain(1, 'me', two)], limits: [{ ...CODEX, you: 0 }] })).toEqual(['30m', '1 session'])
    expect(words({ dayCount: 30 })).toEqual(['30m', '1 session', 'about $5.00'])
    expect(words({ chains: [] })).toEqual([])
  })

  it('says the person\'s time and the agents\' side by side', () => {
    expect(words({ chains: [chain(1, 'me', one), chain(1, 'agent', two)], isBoth: true })[0]).toBe('you 30m, agents 30m')
    expect(words({ isBoth: true })[0]).toBe('you 30m')
  })

  it('says of the limit whose it was, whoever the hours are of: it is the whole account\'s', () => {
    const limit = (over: object) => line({ limits: [{ ...CLAUDE, you: 0, ...over }] }).pop()!
    expect(limit({ you: 42.1, agents: 151.8 }).text).toBe("you 42%, agents 152% of Claude's weekly limit")
    expect(limit({ agents: 152 }).text).toBe("152% of Claude's weekly limit, all by agents")
    expect(limit({ you: 42, elsewhere: 3 }).text).toBe("you 42%, elsewhere 3% of Claude's weekly limit")
    expect(limit({ you: 42, agents: 152 }).title).toContain('two weeks')
    expect(limit({ elsewhere: 3 }).title).toContain('no session here')
  })

  it('adds up what the bars of Plan usage show, by its days and its project', () => {
    const at = (day: number) => new Date(2026, 0, day, 12).getTime() / 1000
    const move = (day: number, baseSid: string | null, pct: number, provider: 'claude' | 'codex' = 'claude') => ({ t: at(day), provider, baseSid, pct })
    const moves = [move(1, 'a', 50), move(2, 'a', 40), move(3, 'b', 100), move(3, null, 5), move(3, 'c', 7, 'codex')]
    const of = { moves, projectByBaseSid: new Map([['a', 'Garden'], ['b', 'Owls'], ['c', 'Owls']]), actorOfMove: ({ baseSid }: { baseSid: string | null }) => (baseSid === 'b' ? 'agent' as const : 'me' as const), dates: ['2026-01-02', '2026-01-03'] }
    expect(limitUseBlock({ ...of, project: null, source: 'all' })).toEqual([{ name: 'Claude', you: 40, agents: 100, elsewhere: 5 }, { name: 'Codex', you: 7, agents: 0, elsewhere: 0 }])
    const bars = buildPlanUsageDaysBlock(moves, of.projectByBaseSid, of.dates, 'claude', of.actorOfMove)
    expect(bars.reduce((sum, day) => sum + day.unattributed + Object.values(day.byProject).reduce((a, b) => a + b, 0), 0)).toBe(145)
    expect(limitUseBlock({ ...of, project: 'Owls', source: 'all' })[0]).toEqual({ name: 'Claude', you: 0, agents: 100, elsewhere: 0 })
    expect(limitUseBlock({ ...of, project: null, source: 'codex' }).map(({ name }) => name)).toEqual(['Codex'])
  })
})
