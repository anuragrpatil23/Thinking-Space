import { describe, expect, it } from 'vitest'
import { parseNativeAiSession } from '@/services/lego_blocks/units/nativeAiSessionParserBlock'
import { claudeSpendSeriesForWindowBlock } from '@/services/lego_blocks/units/sessionSpendSeriesBlock'
import { deriveLimitLedgersBlock } from '@/services/orchestrators/aiLimitShareOrch'

/**
 * A desktop-app Claude sitting never runs the status line, so its spend has to
 * come from its transcript for it to take its share of the plan meters.
 */

const T0 = Date.parse('2026-12-18T09:00:00.000Z')
const at = (ms: number) => new Date(T0 + ms).toISOString()
const MIN = 60_000
const FH = Math.floor(T0 / 1000) + 5 * 3600
const WK = Math.floor(T0 / 1000) + 6 * 86400
const ID = '44444444-4444-4444-8444-444444444444'

// $3 a million input tokens on Sonnet: 100k input is $0.30 a response.
const SONNET = 'claude-sonnet-4-5'
const tokens = (input: number) => ({ input, output: 0, cacheRead: 0, cacheCreation: 0 })

function user(offset: number) {
  return JSON.stringify({
    type: 'user',
    uuid: `u${offset}`,
    sessionId: ID,
    entrypoint: 'claude-desktop',
    cwd: '/Users/me/code/F9',
    timestamp: at(offset),
    message: { content: 'a substantive user message body' },
  })
}

function assistant(offset: number, input: number) {
  return JSON.stringify({
    type: 'assistant',
    uuid: `a${offset}`,
    sessionId: ID,
    timestamp: at(offset),
    message: { model: SONNET, content: [{ type: 'text', text: 'ok' }], usage: { input_tokens: input, output_tokens: 0 } },
  })
}

const sessions = parseNativeAiSession({
  source: 'claude',
  relPath: `${ID}.jsonl`,
  mtime: 0,
  text: [user(0), assistant(MIN, 100_000), assistant(2 * MIN, 100_000), assistant(8 * MIN, 100_000)].join('\n'),
})

describe('claudeSpendSeriesForWindowBlock', () => {
  it('rises from zero at the window start, a point per five minutes, ending on the total', () => {
    const usage = [
      { ts: T0 + MIN, model: SONNET, tokens: tokens(100_000) },
      { ts: T0 + 2 * MIN, model: SONNET, tokens: tokens(100_000) },
      { ts: T0 + 8 * MIN, model: SONNET, tokens: tokens(100_000) },
    ]
    const t0 = T0 / 1000
    expect(claudeSpendSeriesForWindowBlock(usage, T0, Infinity)).toEqual([
      [t0, 0],
      [t0 + 480, 0.9],
    ])
  })

  it('leaves out models it cannot price, and is empty rather than absent', () => {
    expect(
      claudeSpendSeriesForWindowBlock([{ ts: T0, model: 'mystery-model', tokens: tokens(5) }], T0, Infinity),
    ).toEqual([])
  })
})

describe('a desktop sitting with no status line', () => {
  it('carries its spend series from the transcript', () => {
    const series = sessions[0].spendSeries ?? []
    expect(series[series.length - 1]?.[1]).toBeCloseTo(0.9)
  })

  it('takes the movement /usage readings saw while it spent', () => {
    const t = Math.floor(T0 / 1000)
    const reading = (dt: number, fh: number, sd: number) =>
      JSON.stringify({ t: t + dt, p: 'claude', src: 'usage-command', fh, fhr: FH, sd, sdr: WK })
    const log = [reading(-60, 10, 40), reading(600, 13, 41)].join('\n')
    expect(deriveLimitLedgersBlock(sessions, log).shares.get(ID)).toEqual({
      sessionPct: 3,
      weeklyPct: 1,
      approx: false,
    })
  })

  it('defers to the status line when that session has its own rows', () => {
    const t = Math.floor(T0 / 1000)
    const row = (dt: number, fh: number, cost: number) =>
      JSON.stringify({ t: t + dt, p: 'claude', sid: ID, fh, fhr: FH, sd: 40, sdr: WK, cost, model: SONNET })
    const log = [row(-60, 10, 0), row(600, 12, 5)].join('\n')
    // Only the status line's own figures: 2 points, measured, not a blend.
    expect(deriveLimitLedgersBlock(sessions, log).shares.get(ID)?.sessionPct).toBe(2)
  })

  it('counts a subagent once that was started in one sitting and still ran in the next', () => {
    const t = Math.floor(T0 / 1000)
    const other = '55555555-5555-4555-8555-555555555555'
    const row = (id: string, start: number, spendSeries: Array<[number, number]>) =>
      ({ ...sessions[0], sessionId: id, startedIso: at(start * 1000), spendSeries: spendSeries.map(([dt, usd]) => [t + dt, usd] as [number, number]) })
    const rows = [
      // The first sitting's spend goes on (its subagent's) after the second has begun
      row(ID, 0, [[0, 0], [900, 5]]), row(`${ID}::next`, 400, [[400, 0], [700, 1]]),
      row(other, 0, [[0, 0], [900, 6]]),
    ]
    const reading = (dt: number, fh: number) => JSON.stringify({ t: t + dt, p: 'claude', src: 'usage-command', fh, fhr: FH, sd: 40, sdr: WK })
    const { shares } = deriveLimitLedgersBlock(rows, [reading(-60, 10), reading(1200, 20)].join('\n'))
    // Six dollars each: half of the ten points each
    expect(shares.get(other)?.sessionPct).toBeCloseTo(5)
  })
})
