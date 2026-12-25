import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createAiKeysBlock, type AiKeysDocBlock } from '../electron/src/lego_blocks/aiKeysCoreBlock'
import { installLocalStorageMock } from './helpers/localStorageMock'

// A chat message, from sendChatBlock through the real libraries to the one address
// it is sent to, with the key put in only where the keys are held.

const SIGN_IN = { accessToken: 'codex-access-123456', refreshToken: 'codex-refresh-123456', expiresAt: '2099-01-01T00:00:00Z', accountId: 'acct-123' }

async function chatOn(platform: 'electron' | 'capacitor', saved: AiKeysDocBlock, answer: { status?: number; body: string }) {
  const sent: Array<{ url: string; headers: Record<string, string>; body: string }> = []
  const pageFetch = vi.fn()
  const core = createAiKeysBlock({
    store: { read: async () => saved, write: async () => undefined },
    fetch: async (url, init) => {
      sent.push({ url, headers: init.headers as Record<string, string>, body: String(init.body ?? '') })
      return new Response(answer.body, { status: answer.status ?? 200 })
    },
    fromPage: platform === 'capacitor',
  })
  vi.stubGlobal('fetch', pageFetch)
  vi.doMock('@/services/lego_blocks/integrations/fsBlock', () => ({ isElectron: () => platform === 'electron', isCapacitorNative: () => platform === 'capacitor' }))
  vi.doMock('@/services/lego_blocks/integrations/keychainAiKeysBlock', () => ({ createKeychainAiKeysBlock: () => core }))
  const { request, ...rest } = core
  const toMain: unknown[] = []
  vi.stubGlobal('window', platform === 'electron'
    ? { electronAPI: { isElectron: true, aiKeys: { ...rest, request: (_id: string, input: Parameters<typeof request>[0]) => { toMain.push(input); return request(input) }, cancel: async () => undefined } } }
    : {})
  const { sendChatBlock } = await import('@/services/lego_blocks/integrations/aiChatBlock')
  return { sendChatBlock, sent, pageFetch, toMain }
}

const HELLO = [{ role: 'user' as const, content: 'hello' }]

describe.each(['electron', 'capacitor'] as const)('aiChatBlock on %s', (platform) => {
  beforeEach(() => {
    vi.resetModules()
    vi.unstubAllGlobals()
    installLocalStorageMock()
  })

  it('sends Claude its key', async () => {
    const { sendChatBlock, sent, pageFetch, toMain } = await chatOn(platform, { claude: { apiKey: 'sk-ant-key-123456' } }, {
      body: JSON.stringify({ content: [{ type: 'text', text: 'claude-ok' }], usage: { input_tokens: 5, output_tokens: 3 } }),
    })
    const response = await sendChatBlock('claude', HELLO)
    expect(response).toMatchObject({ provider: 'claude', content: 'claude-ok', total_tokens: 8 })
    expect(sent[0].url).toBe('https://api.anthropic.com/v1/messages')
    expect(sent[0].headers['x-api-key']).toBe('sk-ant-key-123456')
    expect(JSON.parse(sent[0].body).messages).toEqual(HELLO)
    expect(pageFetch).not.toHaveBeenCalled()
    expect(JSON.stringify(toMain)).not.toContain('sk-ant')
  })

  it('sends OpenAI its key, and says why it was refused', async () => {
    const { sendChatBlock, sent } = await chatOn(platform, { openai: { apiKey: 'sk-openai-123456' } }, { status: 401, body: '{"error":{"message":"Incorrect API key provided"}}' })
    await expect(sendChatBlock('openai-codex', HELLO)).rejects.toThrow('401 Incorrect API key provided')
    expect(sent).toHaveLength(1)
    expect(sent[0].url).toBe('https://api.openai.com/v1/chat/completions')
  })

  it('uses a Codex sign-in when there is no OpenAI key', async () => {
    const { sendChatBlock, sent } = await chatOn(platform, { codexSignIn: SIGN_IN }, {
      body: [
        'data: {"type":"response.output_text.delta","delta":"oauth-"}',
        'data: {"type":"response.output_text.delta","delta":"codex-ok"}',
        'data: {"type":"response.completed","response":{"model":"gpt-5.3-codex","usage":{"input_tokens":3,"output_tokens":2,"total_tokens":5}}}',
      ].join('\n'),
    })
    const response = await sendChatBlock('openai-codex', HELLO)
    expect(response).toMatchObject({ content: 'oauth-codex-ok', total_tokens: 5 })
    expect(sent[0].url).toBe('https://chatgpt.com/backend-api/codex/responses')
    expect(sent[0].headers).toMatchObject({ Authorization: `Bearer ${SIGN_IN.accessToken}`, 'ChatGPT-Account-Id': 'acct-123' })
  })

  it('sends Azure to the endpoint kept with its key', async () => {
    const { sendChatBlock, sent } = await chatOn(platform, { azure: { apiKey: 'azure-key-123456', endpoint: 'https://mine.openai.azure.com', deployment: 'gpt-5', apiVersion: 'v1' } }, {
      body: '{"choices":[{"message":{"content":"azure-ok"}}]}',
    })
    expect((await sendChatBlock('azure-gpt', HELLO)).content).toBe('azure-ok')
    expect(sent[0].url).toBe('https://mine.openai.azure.com/openai/deployments/gpt-5/chat/completions?api-version=v1')
  })

  it('says there are no credentials rather than sending without', async () => {
    const { sendChatBlock, sent } = await chatOn(platform, {}, { body: '{}' })
    await expect(sendChatBlock('claude', HELLO)).rejects.toThrow('Claude credentials not available')
    await expect(sendChatBlock('openai-codex', HELLO)).rejects.toThrow('Codex credentials not available')
    await expect(sendChatBlock('opensource-ai', HELLO)).rejects.toThrow('No local server')
    expect(sent).toEqual([])
  })

  it('takes no answer that was cut off for a whole one', async () => {
    const claude = await chatOn(platform, { claude: { apiKey: 'sk-ant-key-123456' } }, { body: JSON.stringify({ content: [{ type: 'text', text: 'The first ha' }], stop_reason: 'max_tokens' }) })
    await expect(claude.sendChatBlock('claude', HELLO)).rejects.toThrow('cut off')
    vi.resetModules()
    const openai = await chatOn(platform, { openai: { apiKey: 'sk-openai-123456' } }, { body: '{"choices":[{"finish_reason":"length","message":{"content":"The first ha"}}]}' })
    await expect(openai.sendChatBlock('openai-codex', HELLO)).rejects.toThrow('cut off')
  })

  it('takes nothing an AI said before it declined for an answer', async () => {
    const claude = await chatOn(platform, { claude: { apiKey: 'sk-ant-key-123456' } }, { body: JSON.stringify({ content: [{ type: 'text', text: 'The first ha' }], stop_reason: 'refusal' }) })
    await expect(claude.sendChatBlock('claude', HELLO)).rejects.toThrow('declined')
    vi.resetModules()
    const openai = await chatOn(platform, { openai: { apiKey: 'sk-openai-123456' } }, { body: '{"choices":[{"finish_reason":"content_filter","message":{"content":"The first ha"}}]}' })
    await expect(openai.sendChatBlock('openai-codex', HELLO)).rejects.toThrow('declined')
  })

  it.each([
    ['the connection ended', '', 'cut off'],
    ['a limit was reached', 'data: {"type":"response.failed","response":{"error":{"message":"You have reached your usage limit"}}}', 'You have reached your usage limit'],
  ])('a Codex answer that stops in the middle is not used: %s', async (_why, last, says) => {
    const { sendChatBlock } = await chatOn(platform, { codexSignIn: SIGN_IN }, { body: `data: {"type":"response.output_text.delta","delta":"The first ha"}\n${last}` })
    await expect(sendChatBlock('openai-codex', HELLO)).rejects.toThrow(says)
  })
})
