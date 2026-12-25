import { describe, expect, it } from 'vitest'
import { namedSessionsBlock, sittingAtBlock } from '@/services/lego_blocks/units/namedSessionBlock'
import type { ParsedSession } from '@/services/lego_blocks/units/aiActivityParserBlock'

const session = (path: string, hour: number, more: Partial<ParsedSession> = {}): ParsedSession => ({
  path, source: 'claude-code', project: 'lit-data', topic: `work at ${hour}`, userMsgCount: 2, hadClear: false, mtime: 0,
  startedIso: `2026-12-17T${String(hour).padStart(2, '0')}:00:00Z`, endedIso: `2026-12-17T${String(hour).padStart(2, '0')}:30:00Z`, sessionName: 'lit', ...more,
} as ParsedSession)

describe('sessions by name', () => {
  const now = Date.parse('2026-12-17T12:35:00Z')
  const sessions = [
    session('native/claude/a.jsonl', 8, { activeDurationMs: 1000, touchedPaths: ['/v/old.md', '/v/both.md'] }),
    session('native/claude/a.jsonl#w1', 10, { activeDurationMs: 2000, touchedPaths: ['/v/both.md'] }),
    session('native/claude/b.jsonl', 11, { sessionName: 'other' }),
    session('native/claude/c.jsonl', 12, { sessionName: undefined }),
  ]

  it('gathers every sitting under its name, newest first, and leaves out names nobody used', () => {
    const found = namedSessionsBlock(['lit', 'nobody'], sessions, new Map(), now)
    expect(Object.keys(found)).toEqual(['lit'])
    expect(found.lit).toMatchObject({ project: 'lit-data', activeMs: 3000, isLive: false, lastActiveAt: '2026-12-17T10:30:00Z', files: ['/v/both.md', '/v/old.md'] })
    expect(found.lit.sittings.map(sitting => sitting.id)).toEqual(['native/claude/a.jsonl#w1', 'native/claude/a.jsonl'])
  })

  it('is at work when its transcript was just written, though that part is not parsed yet', () => {
    const found = namedSessionsBlock(['lit'], sessions, new Map([['native/claude/a.jsonl', now - 60_000]]), now)
    expect(found.lit).toMatchObject({ isLive: true, lastActiveAt: new Date(now - 60_000).toISOString() })
  })

  it('finds one with spaces in its name by the one word it posts under', () => {
    const spaced = [session('native/claude/d.jsonl', 9, { sessionName: 'moon plan' })]
    expect(namedSessionsBlock(['moon-plan'], spaced, new Map(), now)['moon plan']?.sittings).toHaveLength(1)
    expect(Object.keys(namedSessionsBlock(['moon-plan', 'moon plan'], spaced, new Map(), now))).toEqual(['moon plan'])
  })

  it('finds the sitting a post was written in', () => {
    const { lit } = namedSessionsBlock(['lit'], sessions, new Map(), now)
    expect(sittingAtBlock(lit, '2026-12-17T08:20:00Z')?.id).toBe('native/claude/a.jsonl')
    expect(sittingAtBlock(lit, '2026-12-17T10:20:00Z')?.id).toBe('native/claude/a.jsonl#w1')
    expect(sittingAtBlock(lit, '2026-12-17T07:00:00Z')?.id).toBe('native/claude/a.jsonl')
  })
})
