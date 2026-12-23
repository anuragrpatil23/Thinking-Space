import { appendFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { createClaudeSessionLimitBlock, fullLimitBlock, limitResetInBlock, limitStopBlock } from '../electron/src/lego_blocks/claudeSessionLimitBlock'

const at = (minute: number) => `2026-12-05T08:${String(minute).padStart(2, '0')}:00.000Z`
const RESET = Date.parse(at(50))
const entry = (type: string, minute: number, content: unknown, more: object = {}) => ({ type, timestamp: at(minute), message: { content }, ...more })
const person = (minute: number) => entry('user', minute, 'Go on', { origin: { kind: 'human' } })
const notice = (minute: number) => entry('user', minute, 'Another session is idle', { isMeta: true })
const works = (minute: number) => entry('assistant', minute, [{ type: 'tool_use', name: 'Bash' }])
const says = (minute: number) => entry('assistant', minute, [{ type: 'text', text: 'Done.' }])
const ends = (minute: number) => ({ type: 'system', subtype: 'turn_duration', timestamp: at(minute) })
const wrapUp = (minute: number) => entry('user', minute, '[Usage limit reached]', { isMeta: true, usageLimitNote: 'wrap_up' })
const refused = (minute: number, words = "You've hit your 5-hour limit · resets 2:50am (America/Chicago)") =>
  entry('assistant', minute, [{ type: 'text', text: words }], { isApiErrorMessage: true, error: 'rate_limit' })

describe('a session the usage limit stopped', () => {
  it('was cut off in the middle of its work, or refused what the person asked', () => {
    expect(limitStopBlock([person(1), works(2), refused(3)])).toBe(RESET)
    expect(limitStopBlock([person(1), says(2), ends(2), person(3), refused(3)])).toBe(RESET)
  })

  it('wrapped up in time: when the limit resets is in the plan\'s own record', () => {
    const limits = JSON.stringify({ rate_limits: { five_hour: { used_percentage: 100, resets_at: RESET / 1000 }, seven_day: { used_percentage: 63, resets_at: RESET / 1000 + 9 } } })
    expect(limitStopBlock([person(1), wrapUp(2), says(3), ends(3)], when => fullLimitBlock(limits, when))).toBe(RESET)
    expect(fullLimitBlock('not json', 0)).toBeNull()
  })

  it('is not one that had finished, was spoken to since, or went on after the reset', () => {
    expect(limitStopBlock([person(1), works(2), says(3), ends(3), notice(4), refused(4)])).toBeNull()
    expect(limitStopBlock([person(1), works(2), refused(3), person(9)])).toBeNull()
    expect(limitStopBlock([person(1), works(2), refused(3), notice(51), says(52)])).toBeNull()
    expect(limitStopBlock([person(1), works(2), refused(3, "You've hit your Fable limit · resets Dec 12 at 1pm (America/Chicago)")])).toBeNull()
  })

  it.each([
    ['7:20pm (America/New_York)', '2026-12-01T23:23:12Z', '2026-12-02T00:20:00.000Z'],
    ['12:10am (Asia/Kolkata)', '2026-12-22T18:00:00Z', '2026-12-22T18:40:00.000Z'],
    ['Jan 2 at 1pm (America/Chicago)', '2026-12-30T05:30:00Z', '2027-01-02T19:00:00.000Z'],
  ])('reads "resets %s"', (words, after, wanted) => {
    expect(new Date(limitResetInBlock(`You've hit your weekly limit · resets ${words}`, Date.parse(after))!).toISOString()).toBe(wanted)
  })

  it('is read again only when its transcript has grown', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'session-limit-'))
    try {
      const file = join(folder, 'a.jsonl')
      const lines = (entries: object[]) => entries.map(one => `${JSON.stringify(one)}\n`).join('')
      writeFileSync(file, lines([person(1), works(2), refused(3)]))
      const stopIn = createClaudeSessionLimitBlock(join(folder, 'none.json'))
      expect(await stopIn(file)).toBe(RESET)
      expect(await stopIn(file)).toBe(RESET)
      appendFileSync(file, lines([person(55), says(56)]))
      expect(await stopIn(file)).toBeNull()
      expect(await stopIn(join(folder, 'gone.jsonl'))).toBeNull()
    } finally { rmSync(folder, { recursive: true, force: true }) }
  })
})
