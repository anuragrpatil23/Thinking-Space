// @vitest-environment node
// Claude Code as the app waits for it: whatever the program does, whoever asked hears back, and nothing is left running.
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeEach, expect, it, vi } from 'vitest'

const place = vi.hoisted(() => ({ dir: '' }))
vi.mock('../electron/src/lego_blocks/childProcessCwdBlock', () => ({ resolveChildCwdBlock: () => place.dir }))
vi.mock('../electron/src/lego_blocks/claudeUsageCommandBlock', () => ({ resolveClaudeCodeBinaryBlock: () => join(place.dir, 'claude') }))

import { cancelClaudeCliRequestBlock, invokeClaudeCliChatBlock, probeClaudeCliBlock } from '../electron/src/lego_blocks/claudeCliBlock'

place.dir = mkdtempSync(join(tmpdir(), 'child-ends-'))
/** The program that stands in for Claude Code. It writes down who it is, and what it started. */
function claudeIs(script: string) {
  writeFileSync(join(place.dir, 'pids'), '')
  writeFileSync(join(place.dir, 'claude'), `#!/bin/bash\necho $$ >> pids\n${script}\n`)
  chmodSync(join(place.dir, 'claude'), 0o755)
}
const started = () => readFileSync(join(place.dir, 'pids'), 'utf-8').split('\n').filter(Boolean).map(Number)
const isRunning = (pid: number) => { try { process.kill(pid, 0); return true } catch { return false } }
const ask = (timeoutMs: number) => invokeClaudeCliChatBlock('r', { model: '', system: '', userPrompt: 'Sum up', timeoutMs })
const DEAF = "trap '' TERM\nwhile :; do sleep 0.1; done"

beforeEach(() => { claudeIs('exit 1') })
afterAll(() => rmSync(place.dir, { recursive: true, force: true }))

it('one that does not listen when its time is up is ended', async () => {
  claudeIs(DEAF)
  expect(await ask(300)).toMatchObject({ ok: false, error: 'timeout after 300ms' })
  expect(started().filter(isRunning)).toEqual([])
}, 10_000)

it('nor does it go on when it was cancelled', async () => {
  claudeIs(DEAF)
  const answer = ask(60_000)
  // Not about how fast it starts: beside the whole check that took over the second vitest waits by itself.
  await vi.waitFor(() => expect(started()).toHaveLength(1), { timeout: 9_000 })
  cancelClaudeCliRequestBlock('r')
  expect(await answer).toMatchObject({ ok: false, error: 'cancelled' })
  expect(started().filter(isRunning)).toEqual([])
}, 10_000)

it('an answer counts when the program is over, though something it started holds its output open', async () => {
  claudeIs('sleep 8 &\necho $! >> pids\necho \'{"result":"The day"}\'')
  expect(await ask(6_000)).toMatchObject({ ok: true, content: 'The day' })
  process.kill(started()[1])
}, 10_000)

it('not there once is not not there for good', async () => {
  claudeIs('echo "being updated" >&2; exit 1')
  expect(await probeClaudeCliBlock()).toEqual({ available: false, version: null })
  claudeIs('echo "3.0.0 (Claude Code)"')
  expect(await probeClaudeCliBlock()).toEqual({ available: true, version: '3.0.0 (Claude Code)' })
})
