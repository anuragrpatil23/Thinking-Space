import { describe, expect, it } from 'vitest'
import { activityDaysBlock, activityProjectsBlock, countActorsBlock, countSourcesBlock } from '@/services/lego_blocks/units/aiActivityFiguresBlock'
import type { ActivityChain, ParsedSession } from '@/services/lego_blocks/units/aiActivityParserBlock'

const at = (day: number, hour: number) => new Date(2026, 11, day, hour).toISOString()
const session = (day: number, more: object = {}) =>
  ({ project: 'Garden', source: 'claude-code', startedIso: at(day, 10), endedIso: at(day, 12), msgCount: 5, userMsgCount: 3, ...more }) as unknown as ParsedSession
const chain = (day: number, more: object = {}) =>
  ({ project: 'Garden', startedIso: at(day, 10), endedIso: at(day, 12), msgCount: 5, sessions: [session(day, more)], ...more }) as unknown as ActivityChain
const RANGE = { startIso: '2026-12-10', endIso: '2026-12-12' }

describe("the AI activity card's figures", () => {
  it('counts the person and agents apart, and only what is in the range', () => {
    const { actorCounts, touchIsos } = countActorsBlock([session(9), session(10), session(11, { actor: 'agent', touchIsos: [at(11, 11), at(20, 1)] })], RANGE)
    expect(actorCounts).toEqual({ me: 1, agents: 1 })
    expect(touchIsos).toEqual([at(11, 11)])
  })

  it('counts by source, reading as the sum of its own', () => {
    const { sourceCounts, readingCounts } = countSourcesBlock([session(10), session(10, { source: 'reading-pdf' }), session(11, { source: 'memorized' }), session(1, { source: 'codex' })], RANGE)
    expect(sourceCounts).toEqual({ claudeCode: 1, codex: 0, chatgpt: 0, grok: 0, reading: 2 })
    expect(readingCounts).toMatchObject({ all: 2, memorized: 1, readingPdf: 1 })
  })

  it('has every day of the range, with the time worked and not the time between', () => {
    const days = activityDaysBlock({ ...RANGE, sessions: [session(10)], chains: [chain(10, { activeDurationMs: 600_000 }), chain(12)] })
    expect(days.map(d => [d.date, d.totalMsgs, d.totalChains, d.byChainProjectDurationMs.Garden])).toEqual([
      ['2026-12-10', 3, 1, 600_000], ['2026-12-11', 0, 0, undefined], ['2026-12-12', 0, 1, 7_200_000],
    ])
  })

  it('puts the project with the most time first', () => {
    const projects = activityProjectsBlock({ ...RANGE, sessions: [session(10)], chains: [chain(10), chain(11, { project: '[telegram]', endedIso: at(11, 15) })] })
    expect(projects.map(p => [p.name, p.totalMs, p.totalSessions, p.sparkline, p.isNoise])).toEqual([
      ['[telegram]', 5 * 3_600_000, 0, [0, 5, 0], true], ['Garden', 2 * 3_600_000, 1, [5, 0, 0], false],
    ])
  })
})
