import { EventEmitter } from 'events'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const child = vi.hoisted(() => ({ spawn: vi.fn(), execFile: vi.fn() }))
vi.mock('child_process', () => ({ ...child, default: child }))
vi.mock('../electron/src/lego_blocks/childProcessCwdBlock', () => ({ resolveChildCwdBlock: () => '/made-up/vault' }))

import { guardIpcForAppPageBlock } from '../electron/src/lego_blocks/appPageOnlyIpcBlock'
import { invokeClaudeCliChatBlock } from '../electron/src/lego_blocks/claudeCliBlock'
import { CLAUDE_USAGE_ARGS_BLOCK } from '../electron/src/lego_blocks/claudeUsageCommandBlock'

beforeEach(() => { vi.clearAllMocks() })

// A page may write `.claude/commands/x.md` in the vault, and such a file can hold a shell line.
describe('Claude Code started in the vault', () => {
  it('runs no command or skill of the vault, and has no tools, whatever the prompt', async () => {
    child.spawn.mockImplementation(() => {
      const proc = Object.assign(new EventEmitter(), { stdout: new EventEmitter(), stderr: new EventEmitter(), kill: vi.fn() })
      setTimeout(() => proc.emit('close', 0), 0)
      return proc
    })
    for (const userPrompt of ['Sum up the day', '/x', '-x']) {
      await invokeClaudeCliChatBlock('r', { model: 'haiku', system: '', userPrompt, timeoutMs: 1000 })
      const args = child.spawn.mock.lastCall![1] as string[]
      expect(args, userPrompt).toContain('--disable-slash-commands')
      expect(args[args.indexOf('--tools') + 1], userPrompt).toBe('')
      // `--tools` takes every word up to the next option, so the prompt must not follow it
      expect(args[args.indexOf('--tools') + 2]).toMatch(/^--/)
      expect(args[args.length - 1].trim()).toBe(userPrompt)
    }
  })

  it('reads the plan usage without the commands of the vault', () => {
    expect(CLAUDE_USAGE_ARGS_BLOCK[CLAUDE_USAGE_ARGS_BLOCK.indexOf('--setting-sources') + 1]).toBe('user')
  })
})

it('a listener put on through the bridge guard can be taken off again', () => {
  const ipc = Object.assign(new EventEmitter(), { handle: vi.fn() })
  guardIpcForAppPageBlock(ipc as never, () => ({ scheme: 'ltm-app', liveSourceUrl: null }))
  const event = { senderFrame: { url: 'ltm-app://-/', parent: null }, sender: { getURL: () => 'ltm-app://-/' } }
  const kept = vi.fn(), once = vi.fn(), early = vi.fn()
  ipc.on('a', kept); ipc.removeListener('a', kept)
  ipc.once('b', once); ipc.emit('b', event); ipc.emit('b', event)
  ipc.once('c', early); ipc.removeListener('c', early)
  expect([ipc.listenerCount('a'), ipc.listenerCount('b'), ipc.listenerCount('c'), once.mock.calls.length]).toEqual([0, 0, 0, 1])
})
