// @vitest-environment jsdom
// The AI goes away at the third of ten (a limit, a refused key, no network): nothing is set aside.
import '@/services/orchestrators/intelligenceOrch'
import '@/services/orchestrators/rssTopicOrch'
import { beforeEach, expect, it, vi } from 'vitest'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'
import { installLocalStorageMock } from './helpers/localStorageMock'

const limit = Object.assign(new Error('429 This request would exceed your rate limit'), { status: 429 })
const create = vi.fn()
vi.mock('@anthropic-ai/sdk', () => ({ default: class { messages = { create } } }))
vi.mock('@/services/lego_blocks/integrations/aiKeysClientBlock', () => ({
  aiFetchBlock: () => fetch, canUseAiBlock: async () => true, HELD_AI_KEY_BLOCK: 'held', startAiKeysBlock: async () => undefined,
  knownAiKeysBlock: () => ({ claude: { saved: true }, local: {} }),
}))

const { anthropicProvider } = await import('@/services/lego_blocks/integrations/intelligence/providers/anthropicProviderBlock')
const { claudeCliProvider } = await import('@/services/lego_blocks/integrations/intelligence/providers/claudeCliProviderBlock')
const { runContract } = await import('@/services/orchestrators/intelligenceOrch')
const { isAiAwayBlock } = await import('@/services/lego_blocks/units/intelligence/intelligenceErrorsBlock')
const { setVaultFSInstance } = await import('@/services/lego_blocks/integrations/fsBlock')
const { s } = await import('@/services/lego_blocks/units/intelligence/schemaBlock')
const topics = await import('@/services/orchestrators/rssTopicOrch')

const DAY = '2026-01-05'
const FILE = `.thinking-space/rss-topics/${DAY}.json`
const story = (id: string) => ({ id, title: id, link: '', feedId: 'f' }) as never
const said = (text: string) => ({ content: [{ type: 'text', text }], stop_reason: 'end_turn', model: 'claude' })
const words = {
  id: 'words', promptVersion: 1, outputSchema: s.string(),
  buildRequest: (input: string) => ({ system: '', messages: [{ role: 'user' as const, content: input }], temperature: 0 }),
  finalize: (value: string) => ({ value, meta: {} }),
}

beforeEach(() => {
  installLocalStorageMock()
  create.mockReset()
})

it('stories that could not be sorted because a limit was reached are sorted later', async () => {
  const vault = createMemoryVaultFsBlock()
  setVaultFSInstance(vault.fs)
  create.mockRejectedValue(limit)
  const pass = await topics.runRssTopicSortPassOrch([story('a'), story('b')], anthropicProvider.id, () => {}, DAY)
  expect(pass).toMatchObject({ failed: 1, providerDown: true })
  expect(JSON.parse(vault.files.get(FILE) ?? '{"skipped":[]}').skipped).toEqual([])
  expect(topics.readRssTopicsOrch(DAY).skipped ?? []).toEqual([])
})

it('knows an AI that is away from a question it cannot answer', async () => {
  const kindOf = async (error: unknown) => {
    create.mockRejectedValueOnce(error)
    const result = await runContract(words as never, `q${Math.random()}` as never, { provider: 'anthropic' })
    return result.ok ? null : [result.error.kind, isAiAwayBlock(result.error)]
  }
  expect(await kindOf(limit)).toEqual(['http-error', true])
  expect(await kindOf(Object.assign(new Error('401 invalid x-api-key'), { status: 401 }))).toEqual(['http-error', true])
  expect(await kindOf(new Error('Connection error.'))).toEqual(['provider-unreachable', true])
  expect(await kindOf(Object.assign(new Error('400 prompt is too long'), { status: 400 }))).toEqual(['http-error', false])
})

it('goes on after a story Claude declines, and stops at a limit of Claude Code', async () => {
  const says = async (answer: object) => {
    vi.stubGlobal('window', Object.assign(window, { electronAPI: { claudeCliProbe: async () => ({ available: true, version: '2' }), claudeCliChat: async () => ({ ok: false, ...answer }) } }))
    const result = await runContract(words as never, `q${Math.random()}` as never, { provider: 'claude-cli' })
    return result.ok ? null : isAiAwayBlock(result.error)
  }
  expect(await says({ error: 'can’t help with this', isAboutQuestion: true })).toBe(false)
  expect(await says({ error: 'Request rejected (429)', httpStatus: 429 })).toBe(true)
  expect(await says({ error: 'not-logged-in' })).toBe(true)
})

it('a question that is stopped is stopped at Claude too, and is not a failure', async () => {
  const stop = new AbortController()
  let sent: AbortSignal | undefined
  create.mockImplementationOnce((_args: unknown, options?: { signal?: AbortSignal }) => new Promise((resolve, reject) => {
    sent = options?.signal
    sent?.addEventListener('abort', () => reject(new Error('Request was aborted.')))
    setTimeout(() => resolve(said('too late')), 200)
  }))
  const asked = runContract(words as never, 'stop me' as never, { provider: 'anthropic', signal: stop.signal })
  await vi.waitFor(() => expect(create).toHaveBeenCalled())
  stop.abort()
  expect(await asked).toMatchObject({ ok: false, error: { kind: 'aborted' } })
  expect(sent?.aborted).toBe(true)
})

it('Claude Code stopped by the person, or by its time limit, is said as that', async () => {
  const stop = new AbortController()
  let end: (value: unknown) => void = () => undefined
  vi.stubGlobal('window', Object.assign(window ?? {}, { electronAPI: {
    claudeCliProbe: async () => ({ available: true, version: '2' }),
    claudeCliChat: () => new Promise(resolve => { end = resolve }),
    claudeCliCancel: async () => end({ ok: false, error: 'cancelled' }),
  } }))
  const asking = claudeCliProvider.chat({ system: '', messages: [], temperature: 0 } as never, stop.signal)
  stop.abort()
  await expect(asking).rejects.toMatchObject({ name: 'AbortError' })
  const slow = claudeCliProvider.chat({ system: '', messages: [], temperature: 0 } as never, new AbortController().signal)
  end({ ok: false, error: 'timeout after 60000ms' })
  await expect(slow).rejects.toMatchObject({ name: 'TimeoutError' })
})

it('what Claude said before it declined is not its answer', async () => {
  create.mockResolvedValueOnce({ content: [{ type: 'text', text: 'The first half of' }], stop_reason: 'refusal', model: 'claude' })
  const result = await runContract(words as never, 'declined' as never, { provider: 'anthropic' })
  expect(result.ok ? result.value : [result.error.kind, isAiAwayBlock(result.error)]).toEqual(['empty-content', false])
})

it('stories a failed batch set aside are sorted when a person asks again', async () => {
  const day = '2026-01-06'
  const vault = createMemoryVaultFsBlock()
  setVaultFSInstance(vault.fs)
  const kept = () => JSON.parse(vault.files.get(`.thinking-space/rss-topics/${day}.json`) ?? '{}')
  const run = () => topics.runRssTopicSortPassOrch([story('tide')], anthropicProvider.id, () => {}, day)
  // Half an answer, which would come back from what is remembered as useless
  create.mockResolvedValue({ ...said('Tides: 1'), stop_reason: 'max_tokens' })
  await run()
  expect(kept().skipped).toEqual(['tide'])
  await run()
  expect(create).toHaveBeenCalledTimes(1)
  await topics.askRssTopicsAgainOrch(day)
  expect(kept().skipped).toEqual([])
  await run()
  expect(create).toHaveBeenCalledTimes(2)
})

it('gives Claude Code the time the asker allows, and a minute when none is said', async () => {
  const chat = vi.fn(async (_id: string, _ask: { timeoutMs: number }) => ({ ok: true, content: 'Read.' }))
  vi.stubGlobal('window', Object.assign(window, { electronAPI: { claudeCliProbe: async () => ({ available: true, version: '2' }), claudeCliChat: chat } }))
  await runContract(words as never, 'a whole call' as never, { provider: 'claude-cli', timeoutMs: 600_000 })
  await runContract(words as never, 'a title' as never, { provider: 'claude-cli' })
  expect(chat.mock.calls.map(([, ask]) => ask.timeoutMs)).toEqual([600_000, 60_000])
})
