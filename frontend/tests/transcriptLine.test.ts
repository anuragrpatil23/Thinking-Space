import { describe, expect, it } from 'vitest'
import { readTranscriptLineBlock } from '@/services/lego_blocks/units/transcriptLineBlock'

// A line may lose what no one asks for, and nothing else.

const LONG = 'a "quoted" word, a back\\slash\\ and "type":"user" — 東京\n'.repeat(400)
const read = (line: unknown, isKnown = true) => readTranscriptLineBlock(JSON.stringify(line), 'claude', isKnown)
const result = { type: 'tool_result', tool_use_id: 't1', content: LONG }

describe('one line of a transcript', () => {
  it('empties the long texts of a tool result and keeps the rest of the line', () => {
    const rest = { uuid: 'u1', timestamp: '2026-12-18T09:00:00Z', isMeta: true, permissionDecision: { source: 'user_temporary' } }
    const line = { type: 'user', toolUseResult: { stdout: LONG }, message: { role: 'user', content: [result] }, ...rest }
    expect(read(line)).toEqual({ type: 'user', toolUseResult: { stdout: '' }, message: { role: 'user', content: [{ ...result, content: '' }] }, ...rest })
  })

  it('keeps every word a person said, also beside a tool result', () => {
    for (const content of [LONG, [{ type: 'text', text: LONG }], [result, { type: 'text', text: LONG }], [result, LONG]]) {
      const line = { type: 'user', message: { role: 'user', content } }
      expect(read(line)).toEqual(line)
    }
  })

  it('keeps an agent\'s line whole, also one that speaks of tool results', () => {
    const line = { type: 'assistant', message: { content: [{ type: 'tool_use', id: 't2', name: 'Bash', input: { command: LONG } }, { type: 'tool_result', content: LONG }] } }
    expect(read(line)).toEqual(line)
  })

  it('passes over other kinds only once the session and its folder are known', () => {
    const line = { type: 'api-request', sessionId: 's1', cwd: '/made/up', body: LONG }
    expect(read(line)).toBeNull()
    expect(read(line, false)).toEqual(line)
    expect(read({ type: 'ai-title', aiTitle: 'Tides' })).toEqual({ type: 'ai-title', aiTitle: 'Tides' })
  })

  it('gives null for a line cut off in the middle', () => {
    const raw = JSON.stringify({ type: 'user', message: { content: [result] } })
    for (const at of [20, 90, raw.length - 3]) expect(readTranscriptLineBlock(raw.slice(0, at), 'claude', false)).toBeNull()
  })

  it('leaves Codex lines as they are', () => {
    const line = { type: 'response_item', payload: { output: LONG } }
    expect(readTranscriptLineBlock(JSON.stringify(line), 'codex', true)).toEqual(line)
  })
})
