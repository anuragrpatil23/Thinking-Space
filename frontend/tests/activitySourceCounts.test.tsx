// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { useAiActivityBlock } from '@/components/lego_blocks/hooks/shared/useAiActivityBlock'
import type { ParsedSession } from '@/services/lego_blocks/units/aiActivityParserBlock'

const { rows } = vi.hoisted(() => ({ rows: [] as unknown[] }))
vi.mock('@/components/lego_blocks/hooks/shared/useAiActivitySessionsBlock', () => ({
  useAiActivitySessionsBlock: () => ({ allSessions: rows, mappingVersion: 0, loading: false, error: null, refresh: () => {} }),
}))

const session = (source: ParsedSession['source'], n: number, actor?: 'agent'): ParsedSession => {
  const at = new Date(Date.now() - n * 60_000).toISOString()
  return { path: `${source}${n}`, source, project: 'garden', topic: 't', userMsgCount: 1, hadClear: false, mtime: 0, startedIso: at, endedIso: at, ...(actor && { actor }) }
}

it('counts for each source the sessions that choosing it shows', () => {
  rows.push(session('claude-code', 1), session('claude-code', 2, 'agent'), session('codex', 3, 'agent'))
  const { result } = renderHook(() => useAiActivityBlock('7d'))
  expect(result.current.actorView).toBe('me')
  expect(result.current.sourceCounts).toMatchObject({ claudeCode: 1, codex: 0 })
  act(() => result.current.setActorView('both'))
  expect(result.current.sourceCounts).toMatchObject({ claudeCode: 2, codex: 1 })
})
