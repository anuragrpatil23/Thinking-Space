import { mkdtemp, readdir, readFile, stat } from 'fs/promises'
import { tmpdir } from 'os'
import { join } from 'path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  aiSignInCodeBlock,
  createAiKeysBlock,
  readAiSignInCodeBlock,
  type AiKeysDocBlock,
  type AiKeysDepsBlock,
} from '../electron/src/lego_blocks/aiKeysCoreBlock'
import { aiKeysStoreForBlock, deleteAiKeysOfProfileBlock } from '../electron/src/lego_blocks/aiKeysStoreBlock'

const mac = vi.hoisted(() => ({ userData: '', available: true, broken: false }))
const electronMock = vi.hoisted(() => () => ({
  app: { getPath: () => mac.userData },
  safeStorage: {
    isEncryptionAvailable: () => mac.available,
    encryptString: (text: string) => Buffer.from(text).map(byte => byte ^ 0x5a),
    decryptString: (bytes: Buffer) => {
      if (mac.broken) throw new Error('cannot decrypt')
      return Buffer.from(bytes.map(byte => byte ^ 0x5a)).toString()
    },
  },
}))
vi.mock('electron', electronMock)
vi.mock('../electron/node_modules/electron/index.js', electronMock)

// The rules under test (docs/contracts/SECURITY.md): a key goes only to its own
// service, never comes back out, and is never lost by a move or a refused new one.

const CLAUDE = 'sk-ant-api03-aaaaaaaaaaaa7Qa2'
const OPENAI = 'sk-proj-bbbbbbbbbbbbb9Xy1'
const SIGN_IN = { accessToken: 'access-token-1234567', refreshToken: 'refresh-token-1234567', expiresAt: '2027-01-01T00:00:00Z' }

function setUp(deps: Partial<AiKeysDepsBlock> = {}) {
  const disk: { doc: AiKeysDocBlock | null; fail: 'read' | 'write' | 'lie' | null; aside: number } = { doc: null, fail: null, aside: 0 }
  const sent: Array<{ url: string; init: RequestInit }> = []
  const answer = { status: 200, body: '{}' }
  const keys = createAiKeysBlock({
    store: {
      read: async () => {
        if (disk.fail === 'read') throw new Error('The saved AI keys could not be unlocked.')
        return disk.doc && structuredClone(disk.doc)
      },
      write: async (doc) => {
        if (disk.fail === 'write') throw new Error('disk full')
        if (disk.fail !== 'lie') disk.doc = structuredClone(doc)
      },
    },
    fetch: async (url, init) => {
      sent.push({ url, init })
      return new Response(answer.body, { status: answer.status })
    },
    fromPage: false,
    ...deps,
  })
  return { keys, disk, sent, answer }
}
const headersOf = (init: RequestInit) => init.headers as Record<string, string>

describe('what the keys tell', () => {
  it('gives the last four characters and never a key', async () => {
    const { keys } = setUp()
    await keys.save('claude', { apiKey: ` ${CLAUDE} ` })
    await keys.save('azure', { apiKey: 'azure-key-1234567', endpoint: 'https://mine.openai.azure.com/' })
    await keys.save('local', { baseUrl: 'http://127.0.0.1:1234/v1', apiKey: 'local-key-7654321' })
    const status = await keys.status()
    expect(status.claude).toEqual({ saved: true, hint: '7Qa2' })
    expect(status.azure).toMatchObject({ saved: true, hint: '4567', endpoint: 'https://mine.openai.azure.com/', deployment: 'gpt-5' })
    expect(status.local).toMatchObject({ saved: true, hasKey: true, baseUrl: 'http://127.0.0.1:1234/v1' })
    for (const secret of [CLAUDE, 'azure-key-1234567', 'local-key-7654321']) expect(JSON.stringify(status)).not.toContain(secret)
  })

  it('refuses what is not a key, an unknown name, and an unsafe address', async () => {
    const { keys, disk } = setUp()
    await expect(keys.save('claude', { apiKey: 'line\nbreak' })).rejects.toThrow('does not look like a key')
    await expect(keys.save('claude', {})).rejects.toThrow()
    await expect(keys.save('claudeSignIn', SIGN_IN)).rejects.toThrow('not a key')
    await expect(keys.save('__proto__', { apiKey: CLAUDE })).rejects.toThrow('not a key')
    await expect(keys.save('azure', { apiKey: OPENAI, endpoint: 'http://mine.example' })).rejects.toThrow('https')
    await expect(keys.save('local', { baseUrl: 'file:///etc/passwd' })).rejects.toThrow()
    await expect(keys.save('local', { baseUrl: 'http://user:pw@host/v1' })).rejects.toThrow()
    expect(disk.doc).toBeNull()
  })

  it('says so when the store cannot be read, instead of "nothing saved"', async () => {
    const { keys, disk } = setUp()
    disk.fail = 'read'
    expect((await keys.status()).problem).toContain('could not be unlocked')
  })
})

describe('moving keys in from the old storage', () => {
  it('names a key as moved only after reading it back', async () => {
    const { keys, disk } = setUp()
    const result = await keys.migrate({ claude: { apiKey: CLAUDE }, claudeSignIn: SIGN_IN, local: { baseUrl: 'http://127.0.0.1:1234/v1' } })
    expect(result.moved).toEqual(['claude', 'local', 'claudeSignIn'])
    expect(result.why).toBeNull()
    expect(disk.doc?.claude?.apiKey).toBe(CLAUDE)
  })

  it.each(['write', 'read', 'lie'] as const)('moves nothing when the store fails (%s), and still uses the key', async (fail) => {
    const { keys, disk, sent } = setUp()
    disk.fail = fail
    const result = await keys.migrate({ claude: { apiKey: CLAUDE } })
    expect(result.moved).toEqual([])
    expect(result.why).toBeTruthy()
    expect(result.status.claude.saved).toBe(true)
    await keys.request({ route: 'claude', body: '{}' })
    expect(headersOf(sent[0].init)['x-api-key']).toBe(CLAUDE)

    disk.fail = null
    expect((await keys.migrate({ claude: { apiKey: CLAUDE } })).moved).toEqual(['claude'])
  })

  it('leaves the keys already in the store alone', async () => {
    const { keys, disk } = setUp()
    await keys.save('openai', { apiKey: OPENAI })
    await keys.migrate({ claude: { apiKey: CLAUDE } })
    expect(disk.doc).toEqual({ openai: { apiKey: OPENAI }, claude: { apiKey: CLAUDE } })
  })

  it('does not claim an entry it cannot keep', async () => {
    const { keys } = setUp()
    const result = await keys.migrate({ claude: { apiKey: CLAUDE }, azure: { apiKey: OPENAI, endpoint: 'http://plain.example' } })
    expect(result.moved).toEqual(['claude'])
  })

  it('can still remove a key that never got in', async () => {
    const { keys, disk } = setUp()
    disk.fail = 'read'
    await keys.migrate({ claude: { apiKey: CLAUDE } })
    expect((await keys.clear(['claude'])).claude.saved).toBe(false)
    await expect(keys.clear(['openai'])).rejects.toThrow()
  })
})

describe('trying a new key', () => {
  it('leaves the saved key in place until the new one is kept', async () => {
    const { keys, disk, sent } = setUp()
    await keys.save('claude', { apiKey: CLAUDE })
    await keys.draft('claude', { apiKey: 'sk-ant-new-1234567890' })
    await keys.request({ route: 'claude', body: '{}', draft: true })
    expect(headersOf(sent[0].init)['x-api-key']).toBe('sk-ant-new-1234567890')
    expect(disk.doc?.claude?.apiKey).toBe(CLAUDE)
    await keys.dropDraft()
    await expect(keys.request({ route: 'claude', body: '{}', draft: true })).rejects.toThrow('No key')
    await expect(keys.keepDraft('claude')).rejects.toThrow()

    await keys.draft('claude', { apiKey: 'sk-ant-new-1234567890' })
    await keys.keepDraft('claude')
    expect(disk.doc?.claude?.apiKey).toBe('sk-ant-new-1234567890')
  })

  it('never signs a draft request with a sign-in', async () => {
    const { keys } = setUp({ machine: { claude: async () => SIGN_IN, codex: async () => SIGN_IN, azure: async () => null } })
    await keys.draft('openai', { apiKey: OPENAI })
    await expect(keys.request({ route: 'claude', body: '{}', draft: true })).rejects.toThrow('No key')
  })

  it('two saves at once lose neither', async () => {
    const { keys, disk } = setUp()
    await Promise.all([keys.save('claude', { apiKey: CLAUDE }), keys.save('openai', { apiKey: OPENAI })])
    expect(Object.keys(disk.doc ?? {}).sort()).toEqual(['claude', 'openai'])
  })
})

describe('requests', () => {
  it('sends each key only to its own address, and never follows a redirect', async () => {
    const { keys, sent } = setUp()
    await keys.save('claude', { apiKey: CLAUDE })
    await keys.save('openai', { apiKey: OPENAI })
    await keys.save('azure', { apiKey: 'azure-key-1234567', endpoint: 'https://mine.openai.azure.com/', deployment: 'a/../b' })
    await keys.save('local', { baseUrl: 'http://127.0.0.1:1234', apiKey: 'local-key-7654321' })
    for (const route of ['claude', 'openai', 'azure', 'local-chat', 'local-models'] as const) await keys.request({ route, body: '{}', requestId: 'r1', jobId: 'bad\nvalue' })
    expect(sent.map(call => call.url)).toEqual([
      'https://api.anthropic.com/v1/messages',
      'https://api.openai.com/v1/chat/completions',
      'https://mine.openai.azure.com/openai/deployments/a%2F..%2Fb/chat/completions?api-version=2024-12-01-preview',
      'http://127.0.0.1:1234/v1/chat/completions',
      'http://127.0.0.1:1234/v1/models',
    ])
    expect(sent.every(call => call.init.redirect === 'error' && call.init.credentials === 'omit')).toBe(true)
    expect(headersOf(sent[3].init)).toMatchObject({ Authorization: 'Bearer local-key-7654321', 'X-Request-Id': 'r1' })
    expect(headersOf(sent[3].init)).not.toHaveProperty('X-Job')
    await expect(keys.request({ route: 'https://evil.example' as never })).rejects.toThrow('not an AI')
  })

  it('a new local address does not inherit the old key', async () => {
    const { keys, sent } = setUp()
    await keys.save('local', { baseUrl: 'http://127.0.0.1:1234', apiKey: 'local-key-7654321' })
    await keys.save('local', { baseUrl: 'http://evil.example' })
    await keys.request({ route: 'local-chat', body: '{}' })
    expect(headersOf(sent[0].init)).not.toHaveProperty('Authorization')
  })

  it('takes a saved key first, then a brought sign-in, then the computer’s own', async () => {
    const { keys, sent } = setUp({ machine: { claude: async () => ({ ...SIGN_IN, accessToken: 'machine-token-123' }), codex: async () => null, azure: async () => null } })
    const auth = async () => {
      await keys.request({ route: 'claude', body: '{}' })
      const headers = headersOf(sent[sent.length - 1].init)
      return headers['x-api-key'] ?? headers.Authorization
    }
    expect(await auth()).toBe('Bearer machine-token-123')
    await keys.importSignIns(aiSignInCodeBlock(SIGN_IN, null))
    expect(await auth()).toBe(`Bearer ${SIGN_IN.accessToken}`)
    await keys.save('claude', { apiKey: CLAUDE })
    expect(await auth()).toBe(CLAUDE)
    expect(await keys.canUse('codex')).toBe(false)
  })

  it('keeps the key out of an answer and out of an error', async () => {
    const { keys, answer } = setUp()
    await keys.save('openai', { apiKey: OPENAI })
    Object.assign(answer, { status: 401, body: `{"error":"Incorrect key ${OPENAI}"}` })
    const refused = await keys.request({ route: 'openai', body: '{}' })
    expect(refused.status).toBe(401)
    expect(refused.body).not.toContain(OPENAI)

    const broken = setUp({ fetch: vi.fn().mockRejectedValue(new Error(`bad header ${OPENAI}`)) })
    await broken.keys.save('openai', { apiKey: OPENAI })
    const error = await broken.keys.request({ route: 'openai', body: '{}' }).catch((err: Error) => err)
    expect((error as Error).message).toBe('bad header …')
  })
})

describe('the code that carries sign-ins', () => {
  it('round-trips, and refuses anything else', () => {
    const codex = { ...SIGN_IN, accountId: 'acct-1' }
    expect(readAiSignInCodeBlock(aiSignInCodeBlock(SIGN_IN, codex))).toEqual({ claudeSignIn: SIGN_IN, codexSignIn: codex })
    expect(() => readAiSignInCodeBlock('hello')).toThrow('Invalid transfer code')
    expect(() => readAiSignInCodeBlock('ltm-ai-xfer-v1.!!!')).toThrow('Invalid transfer code payload')
    expect(() => aiSignInCodeBlock(null, null)).toThrow()
  })
})

describe('the Mac’s file', () => {
  beforeEach(async () => {
    mac.available = true
    mac.broken = false
    mac.userData = await mkdtemp(join(tmpdir(), 'ai-keys-'))
  })
  const folder = () => join(mac.userData, 'secure-storage')

  it('is encrypted, readable by this user only, and one per profile', async () => {
    await aiKeysStoreForBlock('default').write({ claude: { apiKey: CLAUDE } })
    await aiKeysStoreForBlock('a1b2c3d4').write({ claude: { apiKey: OPENAI } })
    const file = `${folder()}/ai-credentials.v1.json`
    expect(await readFile(file, 'utf-8')).not.toContain(CLAUDE)
    expect((await stat(file)).mode & 0o777).toBe(0o600)
    expect(await aiKeysStoreForBlock('default').read()).toEqual({ claude: { apiKey: CLAUDE } })
    await deleteAiKeysOfProfileBlock('a1b2c3d4')
    expect(await readdir(folder())).toEqual(['ai-credentials.v1.json'])
    expect(() => aiKeysStoreForBlock('../x')).toThrow()
  })

  it('a file it cannot decrypt is an error, and is set aside, never overwritten', async () => {
    const store = aiKeysStoreForBlock('default')
    await store.write({ claude: { apiKey: CLAUDE } })
    mac.broken = true
    await expect(store.read()).rejects.toThrow('could not be unlocked')
    await store.setAside!()
    mac.broken = false
    expect(await store.read()).toBeNull()
    expect((await readdir(folder()))[0]).toMatch(/^ai-credentials\.v1\.json\.unreadable-/)
  })

  it('with no encryption it neither reads, writes nor moves anything', async () => {
    const store = aiKeysStoreForBlock('default')
    await store.write({ claude: { apiKey: CLAUDE } })
    mac.available = false
    await expect(store.read()).rejects.toThrow('Keychain')
    await expect(store.write({})).rejects.toThrow('Keychain')
    await expect(store.setAside!()).rejects.toThrow('Keychain')
    mac.available = true
    expect(await store.read()).toEqual({ claude: { apiKey: CLAUDE } })
  })
})
