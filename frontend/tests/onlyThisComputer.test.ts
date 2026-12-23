// Loaded with the file, so that the first question of a test does not wait for them.
import '@/services/orchestrators/intelligenceOrch'
import '@/services/orchestrators/tabAiShapeOrch'
import '@/services/orchestrators/tabServicesOrch'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createAiKeysBlock, type AiKeysDocBlock } from '../electron/src/lego_blocks/aiKeysCoreBlock'
import { mustStayOnThisComputerBlock } from '../electron/src/lego_blocks/thisComputerBlock'
import { installLocalStorageMock } from './helpers/localStorageMock'
import '@/services/orchestrators/tabServicesOrch'

// "Only on this Mac", on the whole way from the question to the network: every request is
// written down, from the page and from main, and none that leaves may hold the question.

const QUESTION = 'something told in confidence'
const HERE = 'http://127.0.0.1:1234/v1'
interface Sent { url: string; init: RequestInit }
let sent: Sent[]
let disk: AiKeysDocBlock
let models: string[]
/** Runs before a question is answered: what changes at the last moment. */
let onChat: (body: { model: string }) => Response | Promise<Response>

const network = async (url: unknown, init: RequestInit = {}) => {
  sent.push({ url: String(url), init })
  if (String(url).endsWith('/chat/completions')) return onChat(JSON.parse(String(init.body)) as { model: string })
  if (String(url).endsWith('/models')) return Response.json({ data: models.map(id => ({ id })) })
  return new Response('', { status: 404 })
}
const withQuestion = () => sent.filter(({ init }) => String(init.body ?? '').includes(QUESTION))
const answer = (content = 'yes') => Response.json({ choices: [{ message: { content } }] })

beforeEach(() => {
  vi.resetModules()
  installLocalStorageMock()
  sent = []
  models = ['qwen']
  onChat = () => answer()
  disk = { local: { baseUrl: HERE, model: 'qwen' }, claude: { apiKey: 'sk-ant-api03-aaaaaaaaaaaa7Qa2' }, openai: { apiKey: 'sk-aaaaaaaaaaaaaaaaaaaa' } } as AiKeysDocBlock
  const core = createAiKeysBlock({ store: { read: async () => structuredClone(disk), write: async (doc) => { disk = structuredClone(doc) } }, fetch: network as never, fromPage: false })
  vi.doMock('@/services/lego_blocks/integrations/fsBlock', () => ({ isElectron: () => true, isCapacitorNative: () => false, getVaultFS: () => null }))
  const { request, ...rest } = core
  vi.stubGlobal('window', Object.assign(new EventTarget(), { electronAPI: { isElectron: true, aiKeys: { ...rest, request: (_id: string, input: never) => request(input), cancel: async () => undefined, machineSignIns: async () => ({ claude: true, codex: false, azure: false }) } } }))
  vi.stubGlobal('fetch', network)
})
afterEach(() => { vi.unstubAllGlobals(); vi.doUnmock('@/services/lego_blocks/integrations/fsBlock') })

const ask = async () => (await import('@/services/orchestrators/tabServicesOrch')).askTabAiOrch(QUESTION, { tab: 't', onlyOnThisMac: true })
const send = async (request: object) => (await import('@/services/lego_blocks/integrations/aiKeysClientBlock')).requestAiBlock({ route: 'local-chat', body: JSON.stringify({ model: 'qwen', messages: [QUESTION] }), onlyThisComputer: true, ...request } as never)

/** The two doors a tab has: for plain text, and for an answer in a shape. */
const askShape = async (more: object = {}) => {
  const { askTabAiShapeOrch } = await import('@/services/orchestrators/tabAiShapeOrch')
  const { s } = await import('@/services/lego_blocks/units/intelligence/schemaBlock')
  return (await askTabAiShapeOrch({ tab: 't', task: 'find', version: 1, instructions: 'Find it.', shape: s.object({ said: s.string() }), onlyOnThisMac: true, ...more }, QUESTION)).value.said
}

describe('a question that must stay on this computer', () => {
  it('goes to the model here, once, and a redirect is refused', async () => {
    expect(await ask()).toBe('yes')
    expect(withQuestion().map(({ url }) => url)).toEqual([`${HERE}/chat/completions`])
    expect(withQuestion()[0].init.redirect).toBe('error')
  })

  it.each([
    ['none is set up', () => { delete disk.local }],
    ['it is on another computer', () => { disk.local = { baseUrl: 'http://192.168.1.20:1234/v1', model: 'qwen' } }],
    ['it is a service online', () => { disk.local = { baseUrl: 'https://openrouter.ai/api/v1', model: 'qwen' } }],
    ['it has only a model that is passed on', () => { disk.local = { baseUrl: HERE, model: '' }; models = ['glm-4.6:cloud'] }],
  ])('is sent to nobody when %s, though Claude and OpenAI are set up', async (_, arrange) => {
    arrange()
    await expect(ask()).rejects.toThrow()
    await expect(askShape()).rejects.toThrow()
    expect(withQuestion()).toEqual([])
  })

  it('is not sent on when the model here gave way to one that is passed on', async () => {
    onChat = () => { models = ['glm-4.6:cloud']; return new Response('no such model', { status: 404 }) }
    await expect(ask()).rejects.toThrow()
    expect(withQuestion().map(({ init }) => (JSON.parse(String(init.body)) as { model: string }).model)).toEqual(['qwen'])
  })

  it('is not sent when the address changed after the first look', async () => {
    const keys = await import('@/services/lego_blocks/integrations/aiKeysClientBlock')
    await keys.startAiKeysBlock()
    await keys.saveAiKeyBlock('local', { baseUrl: 'http://192.168.1.20:1234/v1', model: 'qwen' })
    await expect(send({})).rejects.toThrow('on another computer')
    expect(withQuestion()).toEqual([])
  })

  it('is not sent to a model that is passed on, whoever chose it', async () => {
    await expect(send({ body: JSON.stringify({ model: 'glm-4.6:cloud', messages: [QUESTION] }) })).rejects.toThrow('runs on its maker')
    expect(withQuestion()).toEqual([])
  })

  it('goes to no other kind of AI', async () => {
    for (const route of ['claude', 'openai', 'codex', 'azure']) await expect(send({ route })).rejects.toThrow()
    expect(withQuestion()).toEqual([])
  })

  it('needs a model by name that runs here', () => {
    const body = (model?: string) => JSON.stringify({ model })
    expect(() => mustStayOnThisComputerBlock(HERE, body('qwen'))).not.toThrow()
    for (const wrong of [body(), body(' '), body('qwen3:480b-cloud'), 'not json', 'null']) expect(() => mustStayOnThisComputerBlock(HERE, wrong)).toThrow('othing was sent')
  })
})

describe('asked for in a shape', () => {
  const kept: unknown[] = []
  beforeEach(() => {
    kept.length = 0
    Object.assign((window as unknown as { electronAPI: object }).electronAPI, { intelligenceCacheGet: async () => null, intelligenceCacheSet: async (record: unknown) => { kept.push(record); return { ok: true } } })
    onChat = () => answer('{"said":"the answer"}')
  })
  const runsPage = async () => JSON.stringify((await import('@/services/lego_blocks/units/intelligence/intelligenceTelemetryBlock')).readTelemetryBlock())

  it('goes to the model here also when Claude is the chosen AI, and nothing of it is kept', async () => {
    const { writeDefaultProviderBlock } = await import('@/services/lego_blocks/integrations/intelligence/providerRegistryBlock')
    writeDefaultProviderBlock('anthropic')
    expect(await askShape()).toBe('the answer')
    expect(withQuestion().map(({ url }) => url)).toEqual([`${HERE}/chat/completions`])
    expect(withQuestion()[0].init.redirect).toBe('error')
    expect(kept).toEqual([])
    const page = await runsPage()
    expect(page).toContain('personal-tab.t.find')
    expect(page).not.toContain(QUESTION)
    expect(page).not.toContain('the answer')
  })

  it('keeps no words of an answer in the wrong shape, nor of a server that failed', async () => {
    onChat = () => answer(`{"other":"${QUESTION}"}`)
    await expect(askShape()).rejects.toThrow('form that could not be read')
    onChat = () => new Response(QUESTION, { status: 500 })
    await expect(askShape()).rejects.toThrow()
    expect(await runsPage()).not.toContain(QUESTION)
  })

  it('is not sent when the address changed while it waited its turn', async () => {
    const keys = await import('@/services/lego_blocks/integrations/aiKeysClientBlock')
    const queue = await import('@/services/lego_blocks/integrations/intelligence/jobQueueBlock')
    const real = queue.enqueueIntelligenceJobBlock
    vi.spyOn(queue, 'enqueueIntelligenceJobBlock').mockImplementation((async (key: string, work: () => Promise<unknown>, more: never) => {
      await keys.saveAiKeyBlock('local', { baseUrl: 'http://192.168.1.20:1234/v1', model: 'qwen' })
      return real(key, work, more)
    }) as never)
    await expect(askShape()).rejects.toThrow('on another computer')
    expect(withQuestion()).toEqual([])
  })

  it('asked the ordinary way, it is remembered', async () => {
    const { writeDefaultProviderBlock } = await import('@/services/lego_blocks/integrations/intelligence/providerRegistryBlock')
    writeDefaultProviderBlock('openai-compat')
    expect(await askShape({ onlyOnThisMac: false })).toBe('the answer')
    expect(await askShape({ onlyOnThisMac: false })).toBe('the answer')
    expect(kept).toHaveLength(1)
    expect(withQuestion()).toHaveLength(1)
  })

  it('says in a sentence that it was stopped', async () => {
    const stop = new AbortController()
    stop.abort()
    await expect(askShape({ signal: stop.signal })).rejects.toMatchObject({ problem: 'stopped', message: 'Stopped.' })
    expect(withQuestion()).toEqual([])
  })
})
