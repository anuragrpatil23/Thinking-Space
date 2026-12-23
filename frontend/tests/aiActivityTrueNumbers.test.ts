// What the raw transcripts say, against what the app says (2026-12-23). Each case
// is a fault found by reckoning whole days again from the transcripts, by hand.
import { describe, expect, it } from 'vitest'
import { parseNativeAiSession } from '@/services/lego_blocks/units/nativeAiSessionParserBlock'
import { buildChains, type ParsedSession } from '@/services/lego_blocks/units/aiActivityParserBlock'
import { mergedDurationMsBlock } from '@/services/lego_blocks/units/aiActivityStatsBlock'
import { foldSubagentRowsBlock } from '@/services/lego_blocks/units/aiActivitySubagentRowsBlock'

const FIRST = '11111111-1111-4111-8111-111111111111'
const FORK = '22222222-2222-4222-8222-222222222222'
const MIN = 60_000
const at = (min: number) => new Date(Date.parse('2026-01-05T09:00:00.000Z') + min * MIN).toISOString()

type Extra = Record<string, unknown>
const user = (sid: string, min: number, uuid: string, text: string, extra: Extra = {}) =>
  JSON.stringify({ type: 'user', sessionId: sid, cwd: '/w/garden', timestamp: at(min), uuid, message: { content: text }, ...extra })
const toolResult = (sid: string, min: number, uuid: string, extra: Extra = {}) =>
  JSON.stringify({ type: 'user', sessionId: sid, cwd: '/w/garden', timestamp: at(min), uuid, message: { content: [{ type: 'tool_result', content: 'ok' }] }, ...extra })
const reply = (sid: string, min: number, uuid: string, output: number, extra: Extra = {}) =>
  JSON.stringify({
    type: 'assistant', sessionId: sid, cwd: '/w/garden', timestamp: at(min), uuid, requestId: `req-${uuid}`,
    message: { model: 'claude-opus-5', content: [], usage: { input_tokens: 1, output_tokens: output } }, ...extra,
  })
const parse = (sid: string, lines: string[], relPath = `garden/${sid}.jsonl`) =>
  parseNativeAiSession({ source: 'claude', relPath, mtime: 1, text: lines.join('\n') })
const peer = '<cross-session-message from="x" from-name="helper">\ndone\n</cross-session-message>'
const minutes = (rows: ParsedSession[]) => mergedDurationMsBlock(buildChains(rows)) / MIN

describe('a forked session', () => {
  const copied = { requestSessionId: FIRST }
  const history = (sid: string, extra: Extra) => [
    user(sid, 0, 'u1', 'plan the beds'), reply(sid, 5, 'a1', 100, extra),
    user(sid, 120, 'u2', 'and the paths'), reply(sid, 130, 'a2', 200, extra), toolResult(sid, 131, 'r2'),
  ]
  const own = [user(FORK, 140, 'u3', 'now the pond'), reply(FORK, 150, 'a3', 7)]

  it('counts what was said in it, and leaves the copied history to the session it came from', () => {
    const rows = parse(FORK, [...history(FORK, copied), ...own])
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ sessionId: `${FORK}::u3`, startedIso: at(140), endedIso: at(150), userMsgCount: 1, topic: 'now the pond' })
    expect(rows[0].tokens?.output).toBe(7)
    const first = parse(FIRST, history(FIRST, {}))
    expect(first.map(r => r.tokens?.output)).toEqual([100, 200])
  })

  it('that said nothing of its own is no sitting', () => {
    expect(parse(FORK, history(FORK, copied))).toEqual([])
  })

  it('of a session an agent was driving is still the agent\'s until the person speaks', () => {
    const rows = parse(FORK, [
      user(FORK, 0, 'k', '[spawned-by: lead via start.sh]\ndig'), reply(FORK, 5, 'a1', 1, copied),
      reply(FORK, 10, 'a2', 1), user(FORK, 12, 'u', 'stop there'), reply(FORK, 13, 'a3', 1),
    ])
    expect(rows.map(r => r.actor ?? 'me')).toEqual(['agent', 'me'])
  })
})

describe('tokens', () => {
  it('of one response are the largest its lines report, once', () => {
    const same = { requestId: 'req-1' }
    const rows = parse(FIRST, [user(FIRST, 0, 'u', 'hello'), reply(FIRST, 1, 'a', 3, same), reply(FIRST, 2, 'b', 90, same), reply(FIRST, 3, 'c', 90, same)])
    expect(rows[0].tokens).toMatchObject({ input: 1, output: 90 })
    expect(rows[0].tokensByModel?.['claude-opus-5'].output).toBe(90)
  })

  it('of a Codex session that changed model go to the model that spent them', () => {
    const total = (min: number, input: number, output: number) =>
      JSON.stringify({ type: 'event_msg', timestamp: at(min), payload: { type: 'token_count', info: { total_token_usage: { input_tokens: input, output_tokens: output } } } })
    const model = (name: string) => JSON.stringify({ type: 'turn_context', payload: { model: name } })
    const say = (min: number, text: string) => JSON.stringify({ type: 'event_msg', timestamp: at(min), payload: { type: 'user_message', message: text } })
    const text = [
      JSON.stringify({ type: 'session_meta', payload: { id: FIRST, cwd: '/w/garden' } }),
      model('gpt-a'), say(0, 'start'), total(1, 1000, 100), model('gpt-b'), say(2, 'go on'), total(3, 1500, 120),
    ].join('\n')
    const [row] = parseNativeAiSession({ source: 'codex', relPath: 'x.jsonl', mtime: 1, text })
    expect(row.tokensByModel).toMatchObject({ 'gpt-a': { input: 1000, output: 100 }, 'gpt-b': { input: 500, output: 20 } })
    expect(row.tokens).toMatchObject({ input: 1500, output: 120 })
  })
})

describe('hours', () => {
  it('leave out the time an agent worked between two of your turns, and the breaks', () => {
    const rows = parse(FIRST, [
      user(FIRST, 0, 'u1', 'start'), reply(FIRST, 5, 'a1', 1),
      user(FIRST, 10, 'p1', peer, { isMeta: true }), reply(FIRST, 50, 'a2', 1),
      user(FIRST, 55, 'u2', 'thanks'), reply(FIRST, 60, 'a3', 1),
    ])
    expect(minutes(rows.filter(r => r.actor !== 'agent'))).toBe(10)
    expect(minutes(rows.filter(r => r.actor === 'agent'))).toBe(40)
  })
})

describe('subagents', () => {
  const sub = (name: string, min: number, output: number, folder = 'garden') =>
    parse(FIRST, [
      user(FIRST, min, `${name}-u`, 'look', { isSidechain: true }), user(FIRST, min, `${name}-v`, 'more', { isSidechain: true }),
      reply(FIRST, min + 1, `${name}-a`, output, { isSidechain: true }),
    ], `${folder}/${FIRST}/subagents/${name}.jsonl`)
  const session = parse(FIRST, [
    user(FIRST, 0, 'u1', 'one'), reply(FIRST, 5, 'a1', 10), user(FIRST, 200, 'u2', 'two'), reply(FIRST, 210, 'a2', 20),
  ])

  it('add what they spent to the sitting that started them, and are no rows of their own', () => {
    const given = [...sub('agent-a', 2, 100), ...session, ...sub('agent-b', 3, 1000), ...sub('agent-c', 202, 5)]
    const before = JSON.stringify(given)
    const rows = foldSubagentRowsBlock(given)
    expect(rows.map(r => [r.path, r.userMsgCount, r.tokens?.output])).toEqual([
      [session[0].path, 1, 1110],
      [session[1].path, 1, 25],
    ])
    expect(rows[0].tokensByModel?.['claude-opus-5'].output).toBe(1110)
    expect(JSON.stringify(given)).toBe(before)
  })

  it('are counted once, with the session that started them, when their folder was copied', () => {
    const inFork = sub('agent-a', 2, 100).map(r => ({ ...r, path: r.path.replace(FIRST, FORK) }))
    const fork = parse(FORK, [user(FORK, 0, 'f1', 'three'), reply(FORK, 5, 'f2', 1)])
    const rows = foldSubagentRowsBlock([...fork, ...session, ...inFork, ...sub('agent-a', 2, 100), ...sub('agent-a', 2, 100, 'garden-2')])
    expect(rows.map(r => r.tokens?.output)).toEqual([1, 110, 20])
  })

  it('of a session whose transcript is gone leave one row with all they spent', () => {
    const rows = foldSubagentRowsBlock([...sub('agent-a', 2, 100), ...sub('agent-b', 3, 1000)])
    expect(rows).toHaveLength(1)
    expect(rows[0].tokens?.output).toBe(1100)
  })
})
