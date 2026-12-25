import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  parseClaudeResetPhraseBlock,
  parseClaudeUsageTextBlock,
} from '../electron/src/lego_blocks/claudeUsageTextBlock'

/**
 * `claude -p "/usage"` is how the meters reach someone who only uses the
 * desktop app. Its answer is prose, so these pin the wording it had when this
 * was written (Claude Code 2.1.335 and 2.1.352) and what a miss looks like.
 */

// 2026-12-18 05:51 in Asia/Calcutta (UTC+5:30).
const NOW = Date.parse('2026-12-18T00:21:00.000Z')

const SAMPLE = `You are currently using your subscription to power your Claude Code usage

Current session: 17% used · 2h 57m of 5h · resets Dec 18 at 8am (Asia/Calcutta)
Current week (all models): 57% used · day 6 of 7 · resets Dec 20 at 12:30am (Asia/Calcutta)
Current week (Fable): 26% used · resets Dec 20 at 12:30am (Asia/Calcutta)

What's contributing to your usage?
Approximate · sessions on this machine only · shares overlap`

describe('parseClaudeUsageTextBlock', () => {
  it('reads both meters and their resets from /usage', () => {
    const reading = parseClaudeUsageTextBlock(SAMPLE, NOW)
    expect(reading).toEqual({
      // Same instants the status line reported for these windows.
      session: { usedPercent: 17, resetsAt: 1797561000 },
      weekly: { usedPercent: 57, resetsAt: 1797706800 },
    })
  })

  it('takes the all-models week, never a per-model one', () => {
    const text = 'Current week (Fable): 26% used · resets Dec 20 at 12:30am (Asia/Calcutta)'
    expect(parseClaudeUsageTextBlock(text, NOW)).toBeNull()
  })

  it('gives nothing, not a guess, when there are no meters', () => {
    expect(parseClaudeUsageTextBlock('You are currently using an API key', NOW)).toBeNull()
    expect(parseClaudeUsageTextBlock('', NOW)).toBeNull()
  })

  it('keeps the percentage when the reset phrase is new wording', () => {
    const reading = parseClaudeUsageTextBlock('Current session: 40% used · resets soon', NOW)
    expect(reading?.session).toEqual({ usedPercent: 40, resetsAt: null })
  })
})

describe('parseClaudeResetPhraseBlock', () => {
  it('rolls a date with no year into next year when this year has passed', () => {
    const lateDec = Date.parse('2026-12-31T12:00:00.000Z')
    const at = parseClaudeResetPhraseBlock('resets Jan 2 at 9pm (UTC)', lateDec)
    expect(at).toBe(Date.parse('2027-01-02T21:00:00.000Z') / 1000)
  })

  it('a reset some minutes past is past, not next year', () => {
    const justAfter = Date.parse('2026-12-18T02:40:00.000Z')
    const at = parseClaudeResetPhraseBlock('resets Dec 18 at 8am (Asia/Calcutta)', justAfter)
    expect(at).toBe(Date.parse('2026-12-18T02:30:00.000Z') / 1000)
  })

  it('reads a bare time as the next time it comes round', () => {
    const at = parseClaudeResetPhraseBlock('resets 3am (UTC)', Date.parse('2026-12-18T05:00:00.000Z'))
    expect(at).toBe(Date.parse('2026-12-19T03:00:00.000Z') / 1000)
  })

  it('treats 12am as midnight and 12pm as noon', () => {
    const base = Date.parse('2026-12-18T00:00:00.000Z')
    expect(parseClaudeResetPhraseBlock('resets Dec 18 at 12pm (UTC)', base)).toBe(
      Date.parse('2026-12-18T12:00:00.000Z') / 1000,
    )
    expect(parseClaudeResetPhraseBlock('resets Dec 19 at 12am (UTC)', base)).toBe(
      Date.parse('2026-12-19T00:00:00.000Z') / 1000,
    )
  })

  it('gives null for a zone it cannot place', () => {
    expect(parseClaudeResetPhraseBlock('resets Dec 18 at 8am (Not/AZone)', NOW)).toBeNull()
  })
})

describe('findDesktopClaudeCodeBinaryBlock', () => {
  let root: string | null = null
  afterEach(() => {
    if (root) rmSync(root, { recursive: true, force: true })
    root = null
  })

  it('picks the newest version the desktop app installed', async () => {
    // Imported here: the command block reaches `electron` through the cwd
    // helper, which this test never calls.
    const { findDesktopClaudeCodeBinaryBlock } = await import(
      '../electron/src/lego_blocks/claudeUsageCommandBlock'
    )
    root = mkdtempSync(join(tmpdir(), 'claude-code-'))
    for (const version of ['2.1.9', '2.1.335', '2.1.40']) {
      const dir = join(root, version, 'abc123', 'claude.app', 'Contents', 'MacOS')
      mkdirSync(dir, { recursive: true })
      writeFileSync(join(dir, 'claude'), '')
    }
    mkdirSync(join(root, '2.2.0', 'unfinished'), { recursive: true })
    expect(findDesktopClaudeCodeBinaryBlock(root)).toBe(
      join(root, '2.1.335', 'abc123', 'claude.app', 'Contents', 'MacOS', 'claude'),
    )
    expect(findDesktopClaudeCodeBinaryBlock(join(root, 'missing'))).toBeNull()
  })
})

describe('/usage readings in the usage log', () => {
  let logDir: string | null = null
  afterEach(() => {
    if (logDir) rmSync(logDir, { recursive: true, force: true })
    logDir = null
  })

  const FH = 1797561000
  const WK = 1797706800
  const reading = (asOfMs: number, session: number, weekly: number) => ({
    asOfMs,
    session: { usedPercent: session, resetsAt: FH },
    weekly: { usedPercent: weekly, resetsAt: WK },
  })

  it('fill the chart for someone with no status line, as unattributed movement', async () => {
    const { appendClaudeUsageCommandSampleBlock } = await import(
      '../electron/src/lego_blocks/claudeUsageCommandBlock'
    )
    const { parseClaudeUsageLogBlock, buildLimitLedgerBlock } = await import(
      '@/services/lego_blocks/units/aiLimitShareBlock'
    )
    logDir = mkdtempSync(join(tmpdir(), 'usage-log-'))
    expect(appendClaudeUsageCommandSampleBlock(reading(NOW, 10, 50), logDir)).toBeNull()
    expect(appendClaudeUsageCommandSampleBlock(reading(NOW + 600_000, 14, 52), logDir)).toBeNull()

    const text = readFileSync(join(logDir, 'claude', '2026-12.jsonl'), 'utf8')
    const ledger = buildLimitLedgerBlock(parseClaudeUsageLogBlock(text))
    expect(ledger.entries).toEqual([
      expect.objectContaining({ sid: null, kind: 'session', pct: 4 }),
      expect.objectContaining({ sid: null, kind: 'weekly', pct: 2 }),
    ])
  })

  it('never take movement a session spent', async () => {
    const { parseClaudeUsageLogBlock, buildLimitLedgerBlock } = await import(
      '@/services/lego_blocks/units/aiLimitShareBlock'
    )
    const t0 = Math.floor(NOW / 1000)
    const rows = [
      { t: t0, p: 'claude', sid: 'aaa', fh: 10, fhr: FH, sd: 50, sdr: WK, cost: 1 },
      { t: t0 + 300, p: 'claude', src: 'usage-command', fh: 12, fhr: FH, sd: 51, sdr: WK },
      { t: t0 + 600, p: 'claude', sid: 'aaa', fh: 14, fhr: FH, sd: 52, sdr: WK, cost: 2 },
    ]
    const ledger = buildLimitLedgerBlock(
      parseClaudeUsageLogBlock(rows.map((r) => JSON.stringify(r)).join('\n')),
    )
    const total = (sid: string | null) =>
      ledger.entries.filter((e) => e.sid === sid).reduce((sum, e) => sum + e.pct, 0)
    expect(total('aaa')).toBe(6)
    expect(total('usage-command')).toBe(0)
    expect(total(null)).toBe(0)
  })
})
