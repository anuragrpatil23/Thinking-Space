// Loaded with the file: two imports at once inside a test can miss the mocks below.
import '@/services/lego_blocks/integrations/intelligence/localModelBlock'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { askTabAiOrch, readTabLocalAiOrch } from '@/services/orchestrators/tabServicesOrch'
import { isForwardedModelBlock, isThisComputerUrlBlock } from '@/services/lego_blocks/units/thisComputerBlock'

// "Only on this Mac" is a promise to the person whose words they are. What is tested is what is
// NOT asked: every way there could be no local model ends in an error, and no other AI is tried.

const saved = vi.hoisted(() => ({ current: null as { baseUrl: string; model?: string } | null }))
const models = vi.hoisted(() => ({ current: null as string[] | null }))
const electron = vi.hoisted(() => ({ on: true }))
const send = vi.hoisted(() => vi.fn(async () => ({ response: { content: ' yes ' } })))
const pickAnyAi = vi.hoisted(() => vi.fn(async () => ({ provider: 'claude', model: 'online' })))

vi.mock('@/services/lego_blocks/integrations/fsBlock', () => ({ isElectron: () => electron.on, getVaultFS: () => null }))
vi.mock('@/services/lego_blocks/integrations/aiKeysClientBlock', () => ({
  startAiKeysBlock: async () => {},
  localAiServerBlock: () => (saved.current ? { saved: true, hasKey: false, hint: '', model: '', ...saved.current } : { saved: false, hasKey: false, hint: '', baseUrl: '', model: '' }),
  requestAiBlock: async () => new Response('{}'),
}))
vi.mock('@/services/lego_blocks/units/intelligence/serverProfileBlock', () => ({
  normalizeBaseUrlBlock: (url: string) => url,
  engineNameBlock: () => null,
  peekServerProfileBlock: () => undefined,
  probeServerProfileBlock: async () => (models.current ? { models: models.current, facts: {} } : null),
}))
vi.mock('@/services/lego_blocks/integrations/intelligence/engineMonitorBlock', () => {
  const state = { kind: 'unknown', source: 'none', checkedAt: 0 }
  return { getEngineStateBlock: () => state, refreshEngineStateBlock: async () => state, subscribeEngineStateBlock: () => () => {}, forgetEngineStateBlock: () => {} }
})
vi.mock('@/services/orchestrators/chatOrch', () => ({ sendChatWithTelemetryOrch: send }))
vi.mock('@/services/orchestrators/aiSettingsOrch', () => ({ resolveAiSelectionOrch: pickAnyAi }))

const ask = () => askTabAiOrch('who said this?', { tab: 't', onlyOnThisMac: true })

beforeEach(() => {
  vi.clearAllMocks()
  electron.on = true
  saved.current = { baseUrl: 'http://127.0.0.1:1234/v1', model: 'qwen' }
  models.current = ['qwen']
})

describe('asking only the AI on this Mac', () => {
  it('asks the saved local server, the one that was checked', async () => {
    expect(await ask()).toBe('yes')
    expect(send).toHaveBeenCalledTimes(1)
    // No address is passed: the Mac app sends to the saved one, which is what was checked.
    const [provider, , options] = send.mock.calls[0] as unknown as [string, unknown, { model: string; opensourceAi: Record<string, unknown> }]
    expect(provider).toBe('opensource-ai')
    expect(options.model).toBe('qwen')
    expect(options.opensourceAi).toEqual({ think: false, onlyThisComputer: true })
    expect(await readTabLocalAiOrch()).toEqual({ ready: true, model: 'qwen' })
  })

  it.each([
    ['none is set up', () => { saved.current = null }],
    ['its address is a service online', () => { saved.current = { baseUrl: 'https://openrouter.ai/api/v1', model: 'x' } }],
    ['its address is another computer at home', () => { saved.current = { baseUrl: 'http://192.168.1.20:11434/v1', model: 'x' } }],
    ['it is not running', () => { models.current = null }],
    ['it has no model', () => { saved.current = { baseUrl: 'http://localhost:11434/v1' }; models.current = [] }],
    ['the model only passes the question on', () => { saved.current = { baseUrl: 'http://localhost:11434/v1', model: 'gpt-oss:120b-cloud' } }],
    ['this is not the Mac app', () => { electron.on = false }],
  ])('throws, and asks nobody else, when %s', async (_, arrange) => {
    arrange()
    await expect(ask()).rejects.toThrow()
    expect(send).not.toHaveBeenCalled()
    expect(pickAnyAi).not.toHaveBeenCalled()
    const state = await readTabLocalAiOrch()
    expect(state.ready).toBe(false)
    expect(state.why).toBeTruthy()
  })

  it('picks a model that runs here when the server lists cloud ones too', async () => {
    saved.current = { baseUrl: 'http://localhost:11434/v1' }
    models.current = ['deepseek:671b-cloud', 'llama3.2']
    expect((await readTabLocalAiOrch()).model).toBe('llama3.2')
  })

  it('leaves the ordinary question as it was', async () => {
    await askTabAiOrch('hello')
    expect(pickAnyAi).toHaveBeenCalled()
    expect((send.mock.calls[0] as unknown as [string])[0]).toBe('claude')
  })
})

describe('telling this computer from others', () => {
  it('knows its own addresses and no look-alikes', () => {
    for (const url of ['http://localhost:1/v1', 'http://127.0.0.1:1', 'http://127.0.1.1', 'http://[::1]:8080']) expect(isThisComputerUrlBlock(url)).toBe(true)
    for (const url of ['http://localhost.example.com', 'http://127.0.0.1.evil.com', 'http://10.0.0.2', 'nonsense', 'https://api.openai.com']) expect(isThisComputerUrlBlock(url)).toBe(false)
  })
  it('knows a model that is passed on', () => {
    expect(isForwardedModelBlock('qwen3-coder:480b-cloud')).toBe(true)
    expect(isForwardedModelBlock('glm-4.6:cloud')).toBe(true)
    expect(isForwardedModelBlock('cloudy-7b')).toBe(false)
  })
})
