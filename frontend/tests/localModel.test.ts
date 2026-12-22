import { beforeEach, describe, expect, it, vi } from 'vitest'
import { sendChatBlock } from '@/services/lego_blocks/integrations/aiChatBlock'
import { openaiCompatProvider } from '@/services/lego_blocks/integrations/intelligence/providers/openaiCompatProviderBlock'
import { askLocalModelBlock, currentLocalModelBlock, forgetLocalServerBlock, subscribeLocalModelBlock } from '@/services/lego_blocks/integrations/intelligence/localModelBlock'
import { runContract } from '@/services/orchestrators/intelligenceOrch'
import type { IntelligenceRequest } from '@/services/lego_blocks/units/intelligence/intelligenceRequestBlock'

// A made-up local server behind the real path of a request: what it is asked, what it is sent,
// and what happens when its model is not the one the app was told.

const OLD = 'mlx-community/Qwen3.8-27B-4bit'
const NEW = 'mlx-community/Qwen4-35B-A3B-4bit'

const box = vi.hoisted(() => ({ model: '' }))
vi.mock('@/services/lego_blocks/integrations/fsBlock', () => ({ isElectron: () => true, isCapacitorNative: () => false }))
vi.mock('@/services/lego_blocks/integrations/aiKeysClientBlock', async (original) => {
  const real = await original<typeof import('@/services/lego_blocks/integrations/aiKeysClientBlock')>()
  const local = () => ({ saved: true, hasKey: false, hint: '', baseUrl: 'http://127.0.0.1:1234/v1', model: box.model })
  const requestAiBlock: typeof real.requestAiBlock = (request, signal) => fetch(
    `http://127.0.0.1:1234/v1/${request.route === 'local-models' ? 'models' : 'chat/completions'}`,
    { method: request.body ? 'POST' : 'GET', body: request.body, signal },
  )
  return {
    ...real,
    startAiKeysBlock: async () => {},
    knownAiKeysBlock: () => ({ local: local() }),
    localAiServerBlock: local,
    requestAiBlock,
    aiFetchBlock: () => (_url: unknown, init?: RequestInit) => requestAiBlock({ route: 'local-chat', body: String(init?.body) }, init?.signal ?? undefined),
  }
})
vi.mock('@/services/lego_blocks/integrations/intelligence/intelligenceCacheBlock', () => ({
  readIntelligenceCacheBlock: async () => null,
  writeIntelligenceCacheBlock: async () => undefined,
}))

/** The server: one model, a 404 for any other name, as qwen_server.py answers. */
let loaded = OLD
let supervised = true
let engine: Record<string, unknown> = {}
let state = 'ready'
let available: unknown
let sent: Array<Record<string, unknown>> = []

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

beforeEach(() => {
  loaded = OLD
  supervised = true
  engine = {}
  state = 'ready'
  available = undefined
  sent = []
  box.model = OLD
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} })
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (url.includes(':1233/')) {
      if (!supervised) throw new TypeError('fetch failed')
      return json({ state, ready: state === 'ready', available_models: available, engine: { url: 'http://127.0.0.1:1234/v1', model: loaded, ...engine } })
    }
    if (url.endsWith('/health')) return json({})
    if (url.endsWith('/models')) return json({ data: [{ id: loaded, owned_by: 'mlx-omlx' }] })
    const body = JSON.parse(String(init?.body)) as Record<string, unknown>
    sent.push(body)
    if (body.model !== loaded) return json({ error: { message: `model ${String(body.model)} is not loaded` } }, 404)
    return json({ model: loaded, choices: [{ finish_reason: 'stop', message: { content: 'ok' } }] })
  }))
  forgetLocalServerBlock()
})

const request = (more: Partial<IntelligenceRequest> = {}): IntelligenceRequest => ({ model: OLD, system: 's', messages: [{ role: 'user', content: 'hi' }], temperature: 0, maxTokens: 4096, ...more })
const chat = (more?: Partial<IntelligenceRequest>) => openaiCompatProvider.chat(request(more), new AbortController().signal)
const OFF = { enable_thinking: false, chat_template_kwargs: { enable_thinking: false } }

describe('a model that was switched', () => {
  it('goes to the loaded one from the start when the saved one is not it', async () => {
    loaded = NEW
    expect((await chat()).providerModel).toBe(NEW)
    expect(sent.map(body => body.model)).toEqual([NEW])
    expect((await openaiCompatProvider.availability()).defaultModel).toBe(NEW)
  })

  it.each([true, false])('asks again after a 404 and sends once more (supervised: %s)', async (withSupervisor) => {
    supervised = withSupervisor
    await askLocalModelBlock()
    loaded = NEW
    expect((await chat()).content).toBe('ok')
    expect(sent.map(body => body.model)).toEqual([OLD, NEW])
    expect(sent[1]).toMatchObject(OFF)
  })

  it('does the same for a question a person asks', async () => {
    await askLocalModelBlock()
    loaded = NEW
    const answer = await sendChatBlock('opensource-ai', [{ role: 'user', content: 'hi' }], { model: OLD })
    expect(answer).toMatchObject({ content: 'ok', model: NEW })
  })

  it('says what to do when asking again does not help', async () => {
    vi.mocked(fetch).mockImplementation(async (url) => (String(url).endsWith('/models') ? json({ data: [{ id: 'a' }, { id: 'b' }] }) : json({}, 404)))
    box.model = 'c'
    await expect(chat({ model: 'c' })).rejects.toThrow('The local server does not have c. Load it there, or choose another in Settings')
  })

  it('is read again when the engine comes back with another model', async () => {
    await askLocalModelBlock()
    const heard = vi.fn()
    const stop = subscribeLocalModelBlock(heard)
    state = 'restarting'
    await askLocalModelBlock({ force: true })
    expect(currentLocalModelBlock()).toMatchObject({ up: false, notices: [{ kind: 'off', text: 'The engine is restarting.' }] })
    state = 'ready'
    loaded = NEW
    engine = { name: 'mlx-vlm', is_fallback: true }
    await askLocalModelBlock({ force: true })
    stop()
    expect(heard).toHaveBeenCalled()
    const now = currentLocalModelBlock()
    expect(now).toMatchObject({ up: true, loadedModel: NEW, model: NEW, engineName: 'mlx-vlm' })
    expect(now.notices).toHaveLength(2)
  })
})

describe('thinking', () => {
  it('is switched off in background work, for a model nobody has described too', async () => {
    for (const model of [NEW, 'org/brand-new-thing']) {
      loaded = model
      forgetLocalServerBlock()
      sent = []
      const contract = { id: 't', promptVersion: 1, outputSchema: { kind: 'string' }, buildRequest: () => ({ system: 's', messages: [{ role: 'user', content: 'hi' }], temperature: 0 }), finalize: (value: string) => ({ value, meta: {} }) }
      const result = await runContract(contract as never, `x-${model}` as never, { provider: 'openai-compat', scope: 'ai_activity' })
      expect(result.ok).toBe(true)
      expect(sent[0]).toMatchObject({ model, max_tokens: 4096, ...OFF })
    }
  })

  it('reaches the server where it reads it when a person asks', async () => {
    loaded = NEW
    await sendChatBlock('opensource-ai', [{ role: 'user', content: 'hi' }], { opensourceAi: { think: false } })
    expect(sent[0]).toMatchObject(OFF)
    await sendChatBlock('opensource-ai', [{ role: 'user', content: 'hi' }], { opensourceAi: { think: true } })
    expect(sent[1]).toMatchObject({ chat_template_kwargs: { enable_thinking: true } })
  })

  it('is left alone when it is wanted, and for a model known not to', async () => {
    loaded = NEW
    await chat({ disableReasoning: false })
    loaded = 'gemma-4-26b-it'
    forgetLocalServerBlock()
    await chat()
    for (const body of sent) expect(body).not.toHaveProperty('chat_template_kwargs')
  })
})

describe('the models there are', () => {
  it('are the supervisor’s list with the loaded one marked, else what the server lists', async () => {
    available = [{ id: NEW, size_bytes: 32_000_000_000, can_load: true }, { id: OLD, can_load: false, why_not: 'Not enough memory' }, { size_bytes: 1 }]
    loaded = NEW
    expect((await askLocalModelBlock()).available).toEqual([
      { id: NEW, sizeBytes: 32_000_000_000, loadable: true, loaded: true },
      { id: OLD, loadable: false, why: 'Not enough memory', loaded: false },
    ])
    available = undefined
    expect((await askLocalModelBlock({ force: true })).available).toEqual([{ id: NEW, loaded: true }])
  })
})

describe('a long question', () => {
  it('is waited for past ten minutes, and sent once', async () => {
    const answer = vi.mocked(fetch).getMockImplementation()!
    let chats = 0
    vi.mocked(fetch).mockImplementation((url, init) => {
      if (!String(url).endsWith('/chat/completions')) return answer(url, init)
      chats += 1
      return new Promise((_, reject) => { init?.signal?.addEventListener('abort', () => reject(new DOMException('x', 'AbortError'))) })
    })
    await askLocalModelBlock()
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      const failed = vi.fn()
      void sendChatBlock('opensource-ai', [{ role: 'user', content: 'hi' }]).catch(failed)
      while (chats === 0) await new Promise(resolve => { setImmediate(resolve) })
      await vi.advanceTimersByTimeAsync(25 * 60_000)
      expect(chats).toBe(1)
      expect(failed).not.toHaveBeenCalled()
      await vi.advanceTimersByTimeAsync(6 * 60_000)
      expect(failed).toHaveBeenCalled()
      expect(chats).toBe(1)
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('what the server says of itself', () => {
  it('is asked for structured answers only on the engine that keeps to them', async () => {
    const ask = () => chat({ responseSchema: { kind: 'object', properties: {}, required: [] } as never })
    loaded = NEW
    engine = { name: 'omlx', supports_json_schema: false }
    await ask()
    engine = { name: 'mlx-vlm', is_fallback: true, supports_json_schema: true }
    await askLocalModelBlock({ force: true })
    await ask()
    expect(sent.map(body => 'response_format' in body)).toEqual([false, true])
  })

  it('wins over the table, from the supervisor', async () => {
    loaded = NEW
    engine = { name: 'omlx', context_window: 1_048_576, context_window_tested: 60_000, supports_json_schema: true }
    const local = await askLocalModelBlock()
    expect(local).toMatchObject({ engineName: 'oMLX', profile: { contextWindow: 60_000, supportsJsonSchema: true }, sources: { contextWindow: 'server-tested', jsonSchema: 'server', tools: 'table' } })
  })

  it('a server that is off is said to be, and asked for again once it is back', async () => {
    vi.mocked(fetch).mockRejectedValueOnce(new TypeError('x')).mockRejectedValueOnce(new TypeError('x')).mockRejectedValueOnce(new TypeError('x'))
    expect(await askLocalModelBlock()).toMatchObject({ up: false, notices: [{ kind: 'off', text: 'The server is not running.' }] })
    expect(await askLocalModelBlock({ force: true })).toMatchObject({ up: true, model: OLD, notices: [] })
  })
})
