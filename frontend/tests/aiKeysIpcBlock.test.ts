import { mkdtemp, readFile } from 'fs/promises'
import { tmpdir } from 'os'
import { join } from 'path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const electron = vi.hoisted(() => ({
  userData: '',
  handlers: new Map<string, (event: unknown, ...args: unknown[]) => unknown>(),
  fetch: vi.fn(),
  copied: [] as string[],
}))
const electronMock = vi.hoisted(() => () => ({
  app: { getPath: () => electron.userData },
  safeStorage: {
    isEncryptionAvailable: () => true,
    encryptString: (text: string) => Buffer.from(text).map(byte => byte ^ 0x5a),
    decryptString: (bytes: Buffer) => Buffer.from(bytes.map(byte => byte ^ 0x5a)).toString(),
  },
  ipcMain: { handle: (name: string, handler: never) => electron.handlers.set(name, handler) },
  net: { fetch: electron.fetch },
  clipboard: { writeText: (text: string) => electron.copied.push(text) },
}))
vi.mock('electron', electronMock)
vi.mock('../electron/node_modules/electron/index.js', electronMock)
const SIGN_IN = vi.hoisted(() => ({ accessToken: 'machine-access-123456', refreshToken: 'machine-refresh-123456', expiresAt: '2099-01-01T00:00:00Z' }))
vi.mock('../electron/src/lego_blocks/aiCredentialBlock', () => ({
  readClaudeCredentialsBlock: async () => SIGN_IN,
  readCodexCredentialsBlock: async () => null,
  readAzureTokenBlock: async () => null,
  refreshClaudeTokenBlock: vi.fn(),
  refreshCodexTokenBlock: vi.fn(),
}))

import { registerAiKeysIpcBlock } from '../electron/src/lego_blocks/aiKeysIpcBlock'

// The AI keys as the renderer reaches them: every handler is called here, and none
// may answer with a key.

const KEY = 'sk-ant-api03-aaaaaaaaaaaa7Qa2'
const call = (name: string, ...args: unknown[]) => Promise.resolve(electron.handlers.get(`aiKeys:${name}`)!({ sender: 'default' }, ...args))
const callFrom = (profile: string, name: string, ...args: unknown[]) => Promise.resolve(electron.handlers.get(`aiKeys:${name}`)!({ sender: profile }, ...args))

beforeEach(async () => {
  electron.userData = await mkdtemp(join(tmpdir(), 'ai-keys-ipc-'))
  electron.handlers.clear()
  electron.copied.length = 0
  electron.fetch.mockReset().mockImplementation(async () => new Response('{"ok":true}'))
  registerAiKeysIpcBlock(sender => sender as unknown as string)
})

describe('the AI key handlers', () => {
  it('answer without ever returning a key or a sign-in', async () => {
    const answers = [
      await call('save', 'claude', { apiKey: KEY }),
      await call('status'),
      await call('draft', 'openai', { apiKey: `${KEY}x` }),
      await call('keepDraft', 'openai'),
      await call('dropDraft'),
      await call('migrate', { azure: { apiKey: `${KEY}y` } }),
      await call('canUse', 'claude'),
      await call('machineSignIns'),
      await call('copySignInCode'),
      await call('importSignIns', electron.copied[0]),
      await call('request', 'r1', { route: 'claude', body: '{}' }),
      await call('cancel', 'r1'),
      await call('clear', ['openai']),
    ]
    expect(answers).toHaveLength(electron.handlers.size)
    const told = JSON.stringify(answers)
    for (const secret of [KEY, SIGN_IN.accessToken, SIGN_IN.refreshToken, electron.copied[0]]) expect(told).not.toContain(secret)
    expect(electron.fetch.mock.calls[0][1].headers['x-api-key']).toBe(KEY)
  })

  it('keep each profile’s keys apart', async () => {
    await callFrom('default', 'save', 'claude', { apiKey: KEY })
    await callFrom('a1b2c3d4', 'migrate', { claude: { apiKey: 'sk-ant-other-profile-0001' } })
    expect(await callFrom('default', 'status')).toMatchObject({ claude: { hint: '7Qa2' } })
    expect(await callFrom('a1b2c3d4', 'status')).toMatchObject({ claude: { hint: '0001' } })
  })

  it('note the local server’s address for the CSP, without its key', async () => {
    await call('save', 'local', { baseUrl: 'http://192.168.1.5:1234/v1', apiKey: 'local-key-7654321' })
    const noted = await readFile(join(electron.userData, 'state', 'opensource-ai-base-url.json'), 'utf-8')
    expect(JSON.parse(noted)).toEqual({ baseUrl: 'http://192.168.1.5:1234/v1' })
  })

  it('stop a running request when asked', async () => {
    electron.fetch.mockImplementation((_url: string, init: RequestInit) => new Promise((_, reject) => {
      init.signal!.addEventListener('abort', () => reject(new Error('net::ERR_ABORTED')))
    }))
    await call('save', 'claude', { apiKey: KEY })
    const asked = call('request', 'r2', { route: 'claude', body: '{}' })
    await vi.waitFor(() => expect(electron.fetch).toHaveBeenCalled())
    await expect(call('request', 'r2', { route: 'claude', body: '{}' })).rejects.toThrow('its own id')
    await call('cancel', 'r2')
    await expect(asked).rejects.toThrow('aborted')
  })
})
