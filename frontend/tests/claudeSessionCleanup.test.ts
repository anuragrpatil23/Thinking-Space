import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { closeConversationBlock } from '@/services/lego_blocks/integrations/telegramConversationBlock'

// Runs the scheduler's cleanup in its own process with its own home folder: it
// deletes files, so it must never see the real one.

const MODULE = pathToFileURL(join(__dirname, '../electron/resources/scheduler/claudeSessionCleanupBlock.mjs')).href
const SESSION = 'abcd1234-0000-0000-0000-000000000000'
let home: string
let sessions: string

function clean(): string[] {
  const code = `import(${JSON.stringify(MODULE)}).then(m => process.stdout.write(JSON.stringify(m.deleteClaudeSessionFilesBlock(${JSON.stringify(SESSION)}))))`
  return JSON.parse(execFileSync(process.execPath, ['-e', code], { cwd: home, env: { ...process.env, HOME: home }, encoding: 'utf-8' }))
}

function writeConfig(value: unknown) {
  writeFileSync(join(home, '.thinking-space', 'config.json'), JSON.stringify(value))
}

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), 'session-cleanup-'))
  sessions = join(home, 'Any Vault', 'ai-activity', 'raw-sessions', 'claude-code')
  mkdirSync(sessions, { recursive: true })
  mkdirSync(join(home, '.thinking-space'))
  for (const name of ['2026-12-22_abcd1234.md', '2026-12-22_abcd1234_title.md', '2026-12-22_ffff0000.md']) writeFileSync(join(sessions, name), 'x')
})
afterEach(() => {
  vi.unstubAllEnvs()
  rmSync(home, { recursive: true, force: true })
})

describe('removing a hidden session’s copy from the vault', () => {
  it('works in whatever vault the app has open, and takes only that session', () => {
    writeConfig({ vaultRoot: join(home, 'Any Vault') })
    expect(clean()).toHaveLength(2)
    expect(existsSync(join(sessions, '2026-12-22_ffff0000.md'))).toBe(true)
  })

  it('touches nothing when the vault is not known', () => {
    expect(clean()).toEqual([])
    writeConfig({ vaultRoot: 'Any Vault' })
    expect(clean()).toEqual([])
    writeConfig({ vaultRoot: null })
    expect(clean()).toEqual([])
    expect(existsSync(join(sessions, '2026-12-22_abcd1234.md'))).toBe(true)
  })
})

describe('closing a Telegram conversation', () => {
  const close = () => {
    vi.stubEnv('HOME', home)
    vi.stubEnv('THINKSPC_VAULT_ROOT', '')
    vi.stubEnv('LTM_VAULT_ROOT', '')
    const conversations = join(home, '.thinking-space', 'state', 'telegram', 'conversations')
    mkdirSync(conversations, { recursive: true })
    writeFileSync(join(conversations, 'c1.json'), JSON.stringify({ convId: 'c1', sessionId: SESSION, status: 'active', history: [] }))
    return closeConversationBlock({ convId: 'c1', reason: 'manual' })
  }

  it('removes that session’s copy from the vault the app has open', () => {
    writeConfig({ vaultRoot: join(home, 'Any Vault') })
    expect(close().claudeSessionPaths).toHaveLength(2)
    expect(existsSync(join(sessions, '2026-12-22_ffff0000.md'))).toBe(true)
  })

  it('touches no vault when none is known', () => {
    expect(close().claudeSessionPaths).toEqual([])
    expect(existsSync(join(sessions, '2026-12-22_abcd1234.md'))).toBe(true)
  })
})
