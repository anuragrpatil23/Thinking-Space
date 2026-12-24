// @vitest-environment node
import { EventEmitter } from 'node:events'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PassThrough } from 'node:stream'
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest'

/**
 * `codex app-server` holds 75 to 120 MB for as long as it is open, and answers 45 ms after it is
 * started: it is there while it is asked and for a minute after, never for the day.
 */
const held = vi.hoisted(() => ({ home: '', started: [] as { killed: boolean; stdin: { destroy: (error: Error) => void } }[], isDeaf: false }))
const electronMock = vi.hoisted(() => () => {
  const electron = { app: { getPath: () => held.home, getAppPath: () => held.home, isPackaged: false } }
  return { ...electron, default: electron }
})
vi.mock('electron', electronMock)
vi.mock('../electron/node_modules/electron/index.js', electronMock)
vi.mock('node:os', async (real) => {
  const os = await real<typeof import('node:os')>()
  const mine = { ...os, homedir: () => held.home }
  return { ...mine, default: mine }
})
// Never the real Claude Code of whoever runs this
vi.mock('../electron/src/lego_blocks/claudeUsageCommandBlock', () => ({ resolveClaudeCodeBinaryBlock: () => null, readClaudeUsageCommandBlock: async () => null }))
vi.mock('node:child_process', async (real) => {
  const actual = await real<typeof import('node:child_process')>()
  const spawn = () => {
    const child = Object.assign(new EventEmitter(), {
      stdin: new PassThrough(), stdout: new PassThrough(), killed: false,
      kill() { child.killed = true; setTimeout(() => child.emit('exit', null, 'SIGTERM'), 5) },
    })
    child.stdin.on('data', (line: Buffer) => {
      if (held.isDeaf) return
      const { id, method } = JSON.parse(String(line)) as { id: number; method: string }
      child.stdout.write(`${JSON.stringify({ id, result: method === 'initialize' ? {} : { rateLimits: { planType: 'plus', primary: { usedPercent: 12 } } } })}\n`)
    })
    held.started.push(child)
    return child
  }
  return { ...actual, spawn, default: { ...actual, spawn } }
})

beforeAll(() => {
  held.home = mkdtempSync(join(tmpdir(), 'codex-rests-'))
  for (const folder of ['.codex', '.local/bin']) mkdirSync(join(held.home, folder), { recursive: true })
  writeFileSync(join(held.home, '.codex/auth.json'), '{}')
  writeFileSync(join(held.home, '.local/bin/codex'), '')
})
afterAll(() => rmSync(held.home, { recursive: true, force: true }))
afterEach(() => { vi.useRealTimers() })

it('closes codex a minute after its last answer, and starts it again when asked', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  const { readAiPlanUsageBlock } = await import('../electron/src/lego_blocks/aiPlanUsageBlock')
  const codex = async () => (await readAiPlanUsageBlock()).providers.find((each) => each.id === 'codex')
  const open = () => held.started.filter((child) => !child.killed).length

  expect((await codex())?.state).toBe('ready')
  await vi.advanceTimersByTimeAsync(50_000)
  expect((await codex())?.state).toBe('ready')
  await vi.advanceTimersByTimeAsync(50_000)
  expect([held.started.length, open()]).toEqual([1, 1])

  await vi.advanceTimersByTimeAsync(10_001)
  expect(open()).toBe(0)

  // The one we closed says goodbye late: it must not take the new one with it
  expect((await codex())?.state).toBe('ready')
  await vi.advanceTimersByTimeAsync(20)
  expect((await codex())?.state).toBe('ready')
  expect([held.started.length, open()]).toEqual([2, 1])
})

it('one that never answers is let go, and the next ask starts another; asked as it ends, it is no error of the app', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  const { disposeAiPlanUsageBlock, readAiPlanUsageBlock } = await import('../electron/src/lego_blocks/aiPlanUsageBlock')
  const codex = async () => (await readAiPlanUsageBlock()).providers.find((each) => each.id === 'codex')
  disposeAiPlanUsageBlock()
  const before = held.started.length
  held.isDeaf = true
  const first = codex()
  await vi.advanceTimersByTimeAsync(8_001)
  expect((await first)?.state).toBe('waiting')
  held.isDeaf = false
  expect((await codex())?.state).toBe('ready')
  expect(held.started.slice(before).map((child) => child.killed)).toEqual([true, false])
  // Nobody listening, this would be thrown
  held.started[held.started.length - 1].stdin.destroy(new Error('write EPIPE'))
  await new Promise((next) => { setImmediate(next) })
})
