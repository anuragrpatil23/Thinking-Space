import { EventEmitter } from 'events'
import { expect, it, vi } from 'vitest'

const child = vi.hoisted(() => ({ spawn: vi.fn(), execFile: vi.fn() }))
vi.mock('child_process', () => ({ ...child, default: child }))
vi.mock('../electron/src/lego_blocks/childProcessCwdBlock', () => ({ resolveChildCwdBlock: () => '/made-up/vault' }))

import { invokeClaudeCliChatBlock } from '../electron/src/lego_blocks/claudeCliBlock'

/** What the app makes of what Claude Code printed, and how it ended. */
function answerTo(printed: unknown, code = 0) {
  child.spawn.mockImplementation(() => {
    const proc = Object.assign(new EventEmitter(), { stdout: new EventEmitter(), stderr: new EventEmitter(), kill: vi.fn() })
    setTimeout(() => {
      proc.stdout.emit('data', Buffer.from(typeof printed === 'string' ? printed : JSON.stringify(printed)))
      proc.emit('close', code)
    }, 0)
    return proc
  })
  return invokeClaudeCliChatBlock('r', { model: 'haiku', system: '', userPrompt: 'Sum up the week', timeoutMs: 1000 })
}

it('a limit that is reached is a problem, not the summary', async () => {
  const limit = { type: 'result', subtype: 'success', is_error: true, result: 'You’ve hit your limit · resets 3pm' }
  for (const code of [0, 1]) {
    expect(await answerTo(limit, code)).toMatchObject({ ok: false, error: 'You’ve hit your limit · resets 3pm' })
  }
  expect(await answerTo({ type: 'result', subtype: 'error_during_execution', is_error: true })).toMatchObject({ ok: false, error: 'exit 0' })
})

// As Claude Code 2.1.358 printed them, asked against a stand-in server.
it('says whether Claude is away or it is this question', async () => {
  const problem = { subtype: 'success', is_error: true }
  expect(await answerTo({ ...problem, api_error_status: 429, result: 'API Error: Request rejected (429)' }, 1)).toMatchObject({ ok: false, httpStatus: 429, isAboutQuestion: undefined })
  expect(await answerTo({ ...problem, api_error_status: null, stop_reason: 'refusal', result: "API Error: Haiku 5.5 can't help with this." }, 1)).toMatchObject({ ok: false, httpStatus: undefined, isAboutQuestion: true })
  expect(await answerTo({ ...problem, api_error_status: null, stop_reason: 'stop_sequence', result: "API Error: Claude's response exceeded the 128000 output token maximum." }, 1)).toMatchObject({ ok: false, isAboutQuestion: true })
})

it('nobody logged in is said as before', async () => {
  expect(await answerTo('Not logged in · Please run /login')).toMatchObject({ ok: false, error: 'not-logged-in' })
  expect(await answerTo({ is_error: true, result: 'Invalid API key · Please run /login' }, 1)).toMatchObject({ ok: false, error: 'not-logged-in' })
})

it('a summary that tells of logging in is a summary', async () => {
  const result = 'Fixed the sign-in: it now says “Please run /login”.'
  expect(await answerTo({ is_error: false, result })).toMatchObject({ ok: true, content: result })
})

it('a refusal is no answer, also when it is not called an error', async () => {
  const refused = { subtype: 'success', is_error: false, stop_reason: 'refusal', result: 'I can\u2019t help with this.' }
  expect(await answerTo(refused)).toMatchObject({ ok: false, isAboutQuestion: true, error: 'I can\u2019t help with this.' })
})

it('an answer that was cut off is not given on as a whole one', async () => {
  const cut = { subtype: 'success', is_error: false, stop_reason: 'max_tokens', result: 'The week began with' }
  expect(await answerTo(cut)).toMatchObject({ ok: false, isAboutQuestion: true })
})
