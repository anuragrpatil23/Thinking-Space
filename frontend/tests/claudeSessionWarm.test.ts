import { appendFileSync, mkdtempSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { createClaudeSessionWarmBlock, sessionWarmUntilBlock } from '../electron/src/lego_blocks/claudeSessionWarmBlock'

const reply = (time: string, hour: number, five = 0, more = {}) => ({ type: 'assistant', timestamp: `2026-12-23T${time}:00Z`, message: { usage: { cache_read_input_tokens: 9, cache_creation: { ephemeral_1h_input_tokens: hour, ephemeral_5m_input_tokens: five } } }, ...more })
const at = (time: string) => Date.parse(`2026-12-23T${time}:00Z`)

describe('until when a session is warm', () => {
  it('counts from its last reply, for as long as that one was kept', () => {
    expect(sessionWarmUntilBlock([reply('09:00', 4), reply('10:00', 4)])).toBe(at('11:00'))
    expect(sessionWarmUntilBlock([reply('09:00', 4), reply('10:00', 0, 4)])).toBe(at('10:05'))
    // It only read what was kept, which keeps it as long again.
    expect(sessionWarmUntilBlock([reply('09:00', 4), reply('10:00', 0)])).toBe(at('11:00'))
  })

  it('counts no agent inside it, no error and nothing after it, and starts over when it was made short', () => {
    const later = [reply('10:30', 4, 0, { isSidechain: true }), reply('10:40', 4, 0, { isApiErrorMessage: true }), { type: 'user', timestamp: '2026-12-23T10:50:00Z' }]
    expect(sessionWarmUntilBlock([reply('10:00', 4), ...later])).toBe(at('11:00'))
    expect(sessionWarmUntilBlock([reply('10:00', 4), { type: 'system', subtype: 'compact_boundary' }])).toBeNull()
    expect(sessionWarmUntilBlock([])).toBeNull()
  })

  it('reads a transcript again when it has grown', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'warm-'))
    const file = join(folder, 'one.jsonl')
    writeFileSync(file, `cut off"}\n${JSON.stringify(reply('09:00', 4))}\n`)
    const warmUntilIn = createClaudeSessionWarmBlock()
    expect(await warmUntilIn(file)).toBe(at('10:00'))
    appendFileSync(file, `${JSON.stringify(reply('09:30', 4))}\n`)
    expect(await warmUntilIn(file)).toBe(at('10:30'))
    expect(await warmUntilIn(join(folder, 'none.jsonl'))).toBeNull()
    rmSync(folder, { recursive: true })
  })
})
