import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createAiKeysBlock, type AiKeysDocBlock } from '../electron/src/lego_blocks/aiKeysCoreBlock'
import { installLocalStorageMock } from './helpers/localStorageMock'

// Moving the AI keys out of localStorage, end to end, on both kinds of device, and
// that nothing but a proven write deletes the old copy.

const MANUAL = 'ltm-ai-manual-credentials'
const OAUTH = 'ltm-ai-oauth-credentials'
const CLAUDE = 'sk-ant-api03-aaaaaaaaaaaa7Qa2'
const SIGN_IN = { accessToken: 'access-token-1234567', refreshToken: 'refresh-token-1234567', expiresAt: '2027-01-01T00:00:00Z' }

const everything = () => JSON.stringify(Array.from({ length: localStorage.length }, (_, at) => localStorage.getItem(localStorage.key(at)!)))
const platform = (electron: boolean, native: boolean) =>
  vi.doMock('@/services/lego_blocks/integrations/fsBlock', () => ({ isElectron: () => electron, isCapacitorNative: () => native }))

/** Main, played by the same core it runs, behind the bridge's shape. */
function onMac() {
  const disk: { doc: AiKeysDocBlock | null; fail: boolean } = { doc: null, fail: false }
  const sent: Array<{ url: string; init: RequestInit }> = []
  const core = createAiKeysBlock({
    store: {
      read: async () => disk.doc && structuredClone(disk.doc),
      write: async (doc) => {
        if (disk.fail) throw new Error("This Mac's Keychain is not available to the app.")
        disk.doc = structuredClone(doc)
      },
    },
    fetch: async (url, init) => { sent.push({ url, init }); return new Response('{"ok":true}') },
    fromPage: false,
  })
  const { request, ...rest } = core
  const aiKeys = {
    ...rest,
    request: (_callId: string, input: Parameters<typeof request>[0]) => request(input),
    cancel: vi.fn(async () => undefined),
    machineSignIns: async () => ({ claude: true, codex: false, azure: false }),
    copySignInCode: vi.fn(async () => undefined),
  }
  platform(true, false)
  vi.stubGlobal('window', { electronAPI: { isElectron: true, aiKeys } })
  return { disk, sent, aiKeys }
}

/** An iPhone, with the Keychain plugin played by a map. */
function onPhone() {
  const chain = { items: new Map<string, string>(), fail: false }
  platform(false, true)
  vi.stubGlobal('window', {})
  vi.doMock('@/services/lego_blocks/units/keychainBlock', () => ({
    readKeychainBlock: async (name: string) => {
      if (chain.fail) throw new Error('The Keychain did not answer (-25308).')
      return chain.items.get(name) ?? null
    },
    writeKeychainBlock: async (name: string, value: string) => {
      if (chain.fail) throw new Error('The Keychain did not answer (-25308).')
      chain.items.set(name, value)
    },
    removeKeychainBlock: async (name: string) => { chain.items.delete(name) },
  }))
  return chain
}

const client = () => import('@/services/lego_blocks/integrations/aiKeysClientBlock')

beforeEach(() => {
  vi.resetModules()
  installLocalStorageMock()
  localStorage.setItem(MANUAL, JSON.stringify({ claude: { apiKey: CLAUDE }, opensourceAi: { baseUrl: 'http://127.0.0.1:1234/v1' } }))
  localStorage.setItem(OAUTH, JSON.stringify({ claude: SIGN_IN }))
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.doUnmock('@/services/lego_blocks/units/keychainBlock')
})

describe('the first start after the update', () => {
  it('on the Mac: main has every key, and localStorage has no part of one', async () => {
    const { disk } = onMac()
    const { readAiKeysBlock, unmovedAiKeysBlock, knownAiKeysBlock } = await client()
    const status = await readAiKeysBlock()
    expect(disk.doc).toEqual({ claude: { apiKey: CLAUDE }, local: { baseUrl: 'http://127.0.0.1:1234/v1' }, claudeSignIn: SIGN_IN })
    expect(status.claude).toEqual({ saved: true, hint: '7Qa2' })
    expect(knownAiKeysBlock().local.baseUrl).toBe('http://127.0.0.1:1234/v1')
    expect(localStorage.getItem(MANUAL)).toBeNull()
    expect(localStorage.getItem(OAUTH)).toBeNull()
    for (const part of [CLAUDE, '7Qa2', SIGN_IN.accessToken, SIGN_IN.refreshToken]) expect(everything()).not.toContain(part)
    expect(unmovedAiKeysBlock()).toEqual({ ids: [], why: null })
  })

  it('on the iPhone: the Keychain has them', async () => {
    const chain = onPhone()
    const { readAiKeysBlock } = await client()
    expect((await readAiKeysBlock()).claudeSignIn).toBe(true)
    expect(JSON.parse(chain.items.get('ai-keys')!).claude.apiKey).toBe(CLAUDE)
    expect(everything()).not.toContain(CLAUDE)
  })

  it('a failed write leaves every old copy as it was, says why, and the key still works; trying again moves it', async () => {
    const { disk, sent } = onMac()
    disk.fail = true
    const before = localStorage.getItem(MANUAL)
    const { readAiKeysBlock, unmovedAiKeysBlock, retryMovingAiKeysBlock, requestAiBlock } = await client()
    expect((await readAiKeysBlock()).claude.saved).toBe(true)
    expect(localStorage.getItem(MANUAL)).toBe(before)
    expect(unmovedAiKeysBlock()).toEqual({ ids: ['claude', 'local', 'claudeSignIn'], why: "This Mac's Keychain is not available to the app." })
    await requestAiBlock({ route: 'claude', body: '{}' })
    expect((sent[0].init.headers as Record<string, string>)['x-api-key']).toBe(CLAUDE)

    disk.fail = false
    await retryMovingAiKeysBlock()
    expect(unmovedAiKeysBlock().ids).toEqual([])
    expect(localStorage.getItem(MANUAL)).toBeNull()
    expect(disk.doc?.claude?.apiKey).toBe(CLAUDE)
  })

  it('a locked Keychain loses nothing', async () => {
    const chain = onPhone()
    chain.fail = true
    const { readAiKeysBlock, unmovedAiKeysBlock } = await client()
    await readAiKeysBlock()
    expect(localStorage.getItem(MANUAL)).toContain(CLAUDE)
    expect(unmovedAiKeysBlock().why).toContain('Keychain did not answer')
  })

  it('main not answering at all loses nothing', async () => {
    const { aiKeys } = onMac()
    aiKeys.migrate = async () => { throw new Error("Error invoking remote method 'aiKeys:migrate': Error: gone") }
    const { startAiKeysBlock, unmovedAiKeysBlock } = await client()
    await startAiKeysBlock()
    expect(localStorage.getItem(MANUAL)).toContain(CLAUDE)
    expect(unmovedAiKeysBlock().why).toBe('gone')
  })

  it('an entry that is no key stays, and is named', async () => {
    onMac()
    localStorage.setItem(MANUAL, JSON.stringify({ claude: { apiKey: CLAUDE }, azure: { apiKey: 'azure-key-1234567', endpoint: 'http://plain.example' } }))
    const { startAiKeysBlock, unmovedAiKeysBlock } = await client()
    await startAiKeysBlock()
    expect(JSON.parse(localStorage.getItem(MANUAL)!)).toEqual({ azure: { apiKey: 'azure-key-1234567', endpoint: 'http://plain.example' } })
    expect(unmovedAiKeysBlock().ids).toEqual(['azure'])
  })
})

describe('changing keys', () => {
  it('a refused new key replaces nothing; an accepted one does', async () => {
    const { disk } = onMac()
    const { tryAiKeyBlock } = await client()
    await tryAiKeyBlock('claude', { apiKey: 'sk-ant-new-1234567890' }, async () => false)
    expect(disk.doc?.claude?.apiKey).toBe(CLAUDE)
    await tryAiKeyBlock('claude', { apiKey: 'sk-ant-new-1234567890' }, async () => true)
    expect(disk.doc?.claude?.apiKey).toBe('sk-ant-new-1234567890')
  })

  it('removing a key removes the copy that would not move', async () => {
    const { disk } = onMac()
    disk.fail = true
    const { startAiKeysBlock, clearAiKeysBlock } = await client()
    await startAiKeysBlock()
    await clearAiKeysBlock(['claude'])
    expect(everything()).not.toContain(CLAUDE)
  })
})

describe('requests from the page', () => {
  it('a local server with no key is asked by the page itself; one with a key by main', async () => {
    const { sent } = onMac()
    const page = vi.fn(async () => new Response('{}'))
    vi.stubGlobal('fetch', page)
    const { requestAiBlock, saveAiKeyBlock } = await client()
    await requestAiBlock({ route: 'local-models' })
    expect(page).toHaveBeenCalledWith('http://127.0.0.1:1234/v1/models', expect.objectContaining({ method: 'GET' }))
    await saveAiKeyBlock('local', { baseUrl: 'http://127.0.0.1:1234/v1', apiKey: 'local-key-7654321' })
    await requestAiBlock({ route: 'local-chat', body: '{}' })
    expect(page).toHaveBeenCalledTimes(1)
    expect(sent[sent.length - 1].url).toBe('http://127.0.0.1:1234/v1/chat/completions')
  })

  it('stopping a request stops it in main', async () => {
    const { aiKeys } = onMac()
    const stop = new AbortController()
    // Stopped once main has the request.
    aiKeys.request = () => new Promise((_, reject) => {
      aiKeys.cancel.mockImplementation(async () => { reject(new Error('aborted')); return undefined })
      queueMicrotask(() => stop.abort())
    })
    const { requestAiBlock } = await client()
    const asked = requestAiBlock({ route: 'claude', body: '{}' }, stop.signal)
    await expect(asked).rejects.toMatchObject({ name: 'AbortError' })
    expect(aiKeys.cancel).toHaveBeenCalledTimes(1)
  })

  it('the web app holds nothing and leaves its storage alone', async () => {
    platform(false, false)
    vi.stubGlobal('window', {})
    const { requestAiBlock, readAiKeysBlock } = await client()
    expect((await readAiKeysBlock()).claude.saved).toBe(false)
    await expect(requestAiBlock({ route: 'claude', body: '{}' })).rejects.toThrow('not in the web app')
  })
})

describe('the GitHub token on the iPad', () => {
  const TOKEN = `github_pat_${'t'.repeat(40)}`
  const KEY = 'ltm-github-source-token'
  const store = () => import('@/services/lego_blocks/integrations/githubTokenStoreBlock')

  it('moves to the Keychain, and is used from where it is until it has', async () => {
    const chain = onPhone()
    localStorage.setItem(KEY, TOKEN)
    chain.fail = true
    const { readPageGithubTokenBlock, isPageGithubTokenUnmovedBlock } = await store()
    expect(await readPageGithubTokenBlock()).toBe(TOKEN)
    expect(isPageGithubTokenUnmovedBlock()).toBe(true)
    chain.fail = false
    expect(await readPageGithubTokenBlock()).toBe(TOKEN)
    expect(localStorage.getItem(KEY)).toBeNull()
    expect(chain.items.get('github-token')).toBe(TOKEN)
  })

  it('is gone from both places once removed', async () => {
    const chain = onPhone()
    localStorage.setItem(KEY, TOKEN)
    const { savePageGithubTokenBlock, clearPageGithubTokenBlock, readPageGithubTokenBlock } = await store()
    await savePageGithubTokenBlock(TOKEN)
    await clearPageGithubTokenBlock()
    expect(chain.items.size).toBe(0)
    expect(await readPageGithubTokenBlock()).toBeNull()
  })
})
