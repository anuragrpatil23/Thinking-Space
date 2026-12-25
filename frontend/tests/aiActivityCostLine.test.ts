import { describe, expect, it } from 'vitest'
import { costLineBlock, limitUseBlock } from '@/components/lego_blocks/units/aiActivityCostLineBlock'
import type { ActivityChain } from '@/services/lego_blocks/units/aiActivityParserBlock'
import { countSittingsBlock } from '@/services/lego_blocks/units/aiActivitySittingCountBlock'
import { buildPlanUsageDaysBlock } from '@/services/lego_blocks/units/aiPlanUsageHistoryBlock'

// The line under the title of AI activity, on made-up sessions.

const session = (id: string, source: string, model: string) => ({ path: `native/${source}/${id}.jsonl`, sessionId: id, source, project: 'Garden', model, tokens: { input: 1_000_000, output: 0, cacheRead: 0, cacheCreation: 0 } })
const chain = (hour: number, actor: 'me' | 'agent', ...sessions: ReturnType<typeof session>[]) =>
  ({ project: 'Garden', actor, startedIso: `2026-01-02T0${hour}:00:00Z`, endedIso: `2026-01-02T0${hour}:30:00Z`, activeDurationMs: 1_800_000, sessions: sessions.map(of => ({ ...of, startedIso: `2026-01-02T0${hour}:00:00Z`, endedIso: `2026-01-02T0${hour}:30:00Z`, userMsgCount: 2, activeDurationMs: 1_800_000 })) }) as unknown as ActivityChain
const one = session('a', 'claude-code', 'claude-opus-4-5')
const two = session('b', 'codex', 'a-model-nobody-knows')
const CLAUDE = { name: 'Claude', you: 12.4, agents: 0, elsewhere: 0 }
const CODEX = { name: 'Codex', you: 3, agents: 0, elsewhere: 0 }
const line = (over: Partial<Parameters<typeof costLineBlock>[0]> = {}) => costLineBlock({ label: 'Last 7 days', chains: [chain(1, 'me', one)], limits: [CLAUDE], dayCount: 7, ...over })
/** The lines as they read. */
const words = (over?: Parameters<typeof line>[0]) => line(over).map(parts => parts.map(({ text }) => text).join(''))

describe('what the days on show cost', () => {
  it('is a line of work and a line of the weekly limit', () => {
    expect(words()).toEqual(['You worked 30m in 1 sitting, about $5.00', "Claude's weekly limit: you 12%"])
  })

  it('says whose work it is, by what is on show', () => {
    expect(words({ chains: [chain(1, 'agent', one)] })[0]).toBe('Agents worked 30m in 1 sitting, about $5.00')
    expect(words({ chains: [chain(1, 'me', one), chain(1, 'agent', session('c', 'claude-code', 'claude-opus-4-5'))] })[0]).toBe('You worked 30m and agents 30m, in 2 sittings, about $10.00')
  })

  it('says a floor where a model has no price, and gives Codex a line of its own', () => {
    expect(words({ chains: [chain(1, 'me', one), chain(3, 'me', two)], limits: [CLAUDE, CODEX] })).toEqual(['You worked 1h in 2 sittings, at least $5.00', "Claude's weekly limit: you 12%", "Codex's weekly limit: you 3%"])
  })

  it('leaves out what is not known: no price, no meter, more than a week', () => {
    expect(words({ chains: [chain(1, 'me', two)], limits: [{ ...CODEX, you: 0 }] })).toEqual(['You worked 30m in 1 sitting'])
    expect(words({ dayCount: 30 })).toEqual(['You worked 30m in 1 sitting, about $5.00'])
    expect(words({ chains: [], limits: [] })).toEqual([])
  })

  it('says of the limit whose it was, whoever the work is of: it is the whole account\'s', () => {
    const limit = (over: object) => words({ limits: [{ ...CLAUDE, you: 0, ...over }] })[1]
    expect(limit({ you: 42.1, agents: 151.8 })).toBe("Claude's weekly limit: you 42%, agents 152%")
    expect(limit({ agents: 152 })).toBe("Claude's weekly limit: agents 152%")
    expect(limit({ you: 42, agents: 1, elsewhere: 3 })).toBe("Claude's weekly limit: you 42%, agents 1%, elsewhere 3%")
    expect(words({ chains: [], limits: [{ ...CLAUDE, agents: 152 }] })).toEqual(["Claude's weekly limit: you 12%, agents 152%"])
  })

  it('counts a sitting each time, says in how many sessions they were, and leaves out one of the person\'s with no word and under a minute', () => {
    const cut = { ...session('a', 'claude-code', 'claude-opus-4-5'), sessionId: 'a::later' }
    const silent = { ...chain(4, 'me', session('d', 'claude-code', 'claude-opus-4-5')) }
    silent.sessions = silent.sessions.map(of => ({ ...of, userMsgCount: 0, activeDurationMs: 0, endedIso: of.startedIso }))
    const [work] = line({ chains: [chain(1, 'me', one, cut), silent] })
    expect(work[1].text).toBe(' in 2 sittings')
    expect(work[1].title).toContain('2 in 1 session.')
    expect(countSittingsBlock(silent.sessions)).toBe(0)
    // A command is counted as a message, and is no word of theirs either
    expect(countSittingsBlock(silent.sessions.map(of => ({ ...of, userMsgCount: 1 })))).toBe(0)
    // "/usage" and closed again: seconds, and no word. A minute of work counts, and so does one word of a few seconds.
    const lasting = (ms: number, over: object = {}) => countSittingsBlock(silent.sessions.map(of => ({ ...of, userMsgCount: 1, activeDurationMs: ms, endedIso: new Date(Date.parse(of.startedIso) + ms).toISOString(), ...over })))
    expect(lasting(4_000)).toBe(0)
    expect(lasting(60_000)).toBe(1)
    expect(lasting(4_000, { said: [[1, 2]] })).toBe(1)
    // A file without times has no length, and no record of when they wrote: its messages say it
    expect(countSittingsBlock(silent.sessions.map(of => ({ ...of, path: 'raw/2026-01-02_ab.md', userMsgCount: 1 })))).toBe(1)
    expect(countSittingsBlock(silent.sessions.map(of => ({ ...of, actor: 'agent' as const })))).toBe(1)
  })

  it('says on hover which days, what the time is, and what the dollars hold', () => {
    const [[time, , cost]] = line()
    expect(time.title).toBe('Last 7 days. The time you talked with a session, and it worked on what you asked.')
    expect(cost.title).toContain('the helpers they started inside')
    expect(cost.title).toContain('At list prices')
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
