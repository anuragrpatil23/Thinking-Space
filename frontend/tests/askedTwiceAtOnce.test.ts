import '@/services/orchestrators/intelligenceOrch'
import { beforeEach, expect, it, vi } from 'vitest'
import type { IntelligenceRequest } from '@/services/lego_blocks/units/intelligence/intelligenceRequestBlock'
import { s } from '@/services/lego_blocks/units/intelligence/schemaBlock'

// One question from two places at once, in one window and in two: asked once, and each gets the answer.

const chat = vi.fn()
const provider = {
  id: 'claude-cli' as const,
  isConfigured: () => true,
  availability: async () => ({ available: true, defaultModel: 'haiku', details: {} }),
  chat: (request: IntelligenceRequest, signal: AbortSignal) => chat(request, signal) as Promise<unknown>,
}
/** How much the model reads at once; null: as its profile says. */
const room = vi.hoisted(() => ({ tokens: null as number | null }))
vi.mock('@/services/lego_blocks/units/intelligence/modelProfileBlock', async (original) => {
  const own = await original<typeof import('@/services/lego_blocks/units/intelligence/modelProfileBlock')>()
  return { ...own, resolveModelProfileBlock: (...args: Parameters<typeof own.resolveModelProfileBlock>) => ({ ...own.resolveModelProfileBlock(...args), ...(room.tokens ? { contextWindow: room.tokens } : {}) }) }
})
vi.mock('@/services/lego_blocks/integrations/intelligence/providerRegistryBlock', () => ({ resolveProviderBlock: () => provider, listProvidersBlock: () => [provider] }))

const said = (content: string) => ({ content, reasoning: '', latencyMs: 1, finishReason: 'stop', providerModel: 'haiku', usage: { promptTokens: 1, completionTokens: 1 } })
const contract = {
  id: 'twice', promptVersion: 1, outputSchema: s.string(),
  buildRequest: (input: string) => ({ system: '', messages: [{ role: 'user' as const, content: input }], temperature: 0 }),
  finalize: (value: string) => (value === 'useless' ? null : { value, meta: {} }),
}
/** A provider that answers when told, or stops when it is stopped. */
function slowly() {
  const answers: Array<(content: string) => void> = []
  chat.mockImplementation((_request, signal: AbortSignal) => new Promise((resolve, reject) => {
    answers.push(content => resolve(said(content)))
    signal.addEventListener('abort', () => reject(signal.reason))
  }))
  return answers
}

/** What main keeps, and one lock for all windows, as the browser has it. */
const disk = new Map<string, unknown>()
const held = new Map<string, Promise<unknown>>()
const locks = {
  request: async (name: string, options: { ifAvailable?: boolean }, work: (lock: object | null) => Promise<unknown>) => {
    if (held.has(name) && options.ifAvailable) return work(null)
    while (held.has(name)) await held.get(name)
    const done = work({})
    held.set(name, done.catch(() => undefined))
    try { return await done } finally { held.delete(name) }
  },
}
vi.stubGlobal('navigator', { locks })
vi.stubGlobal('window', Object.assign(new EventTarget(), { electronAPI: {
  intelligenceCacheGet: async (task: string, key: string) => disk.get(`${task}/${key}`) ?? null,
  intelligenceCacheSet: async (record: { taskId: string; cacheKey: string }) => { disk.set(`${record.taskId}/${record.cacheKey}`, record); return { ok: true } },
} }))

async function openWindow() {
  vi.resetModules()
  const { runContract } = await import('@/services/orchestrators/intelligenceOrch')
  return (question: string, options = {}) => runContract(contract as never, question as never, options)
}

beforeEach(() => { chat.mockReset(); disk.clear() })

it('one that leaves does not take the answer from the other', async () => {
  const ask = await openWindow()
  const answers = slowly()
  const leaving = new AbortController()
  const first = ask('q', { signal: leaving.signal })
  const second = ask('q', { signal: new AbortController().signal })
  await vi.waitFor(() => expect(answers).toHaveLength(1))
  leaving.abort()
  expect(await first).toMatchObject({ ok: false, error: { kind: 'aborted' } })
  answers[0]('the answer')
  expect(await second).toMatchObject({ ok: true, value: 'the answer' })
  expect(chat).toHaveBeenCalledTimes(1)
})

it('a page that is left and opened again gets its answer', async () => {
  const ask = await openWindow()
  const answers = slowly()
  const left = new AbortController()
  const first = ask('q', { signal: left.signal })
  await vi.waitFor(() => expect(answers).toHaveLength(1))
  left.abort()
  const again = ask('q', { signal: new AbortController().signal })
  await vi.waitFor(() => expect(answers).toHaveLength(2))
  answers[1]('the answer')
  expect(await again).toMatchObject({ ok: true, value: 'the answer' })
  expect(await first).toMatchObject({ ok: false, error: { kind: 'aborted' } })
})

it('two windows pay for it once', async () => {
  const answers = slowly()
  const one = (await openWindow())('q')
  const two = (await openWindow())('q')
  await vi.waitFor(() => expect(answers).toHaveLength(1))
  await new Promise(resolve => setTimeout(resolve, 20))
  answers[0]('the answer')
  expect([await one, await two]).toMatchObject([{ value: 'the answer' }, { value: 'the answer', cacheHit: true }])
  expect(chat).toHaveBeenCalledTimes(1)
})

it('work on its own does not pay again and again for an answer the app can make nothing of; a person may ask again', async () => {
  const ask = await openWindow()
  chat.mockResolvedValue(said('useless'))
  for (let look = 0; look < 3; look += 1) expect(await ask('q')).toMatchObject({ ok: false, error: { kind: 'empty-content' } })
  expect(chat).toHaveBeenCalledTimes(1)
  chat.mockResolvedValue(said('better'))
  expect(await ask('q', { priority: 'interactive' })).toMatchObject({ ok: true, value: 'better' })
  chat.mockRejectedValueOnce(new Error('Connection error.')).mockResolvedValue(said('fine'))
  expect(await ask('p')).toMatchObject({ ok: false })
  expect(await ask('p')).toMatchObject({ ok: true, value: 'fine' })
})

it('asked for anew in two windows, the second is not given the old answer when the first gets none', async () => {
  const [one, two] = [await openWindow(), await openWindow()]
  chat.mockResolvedValue(said('old'))
  await one('q')
  const answers: Array<{ resolve: (value: unknown) => void; reject: (error: Error) => void }> = []
  chat.mockImplementation(() => new Promise((resolve, reject) => { answers.push({ resolve, reject }) }))
  const first = one('q', { refresh: true })
  await vi.waitFor(() => expect(answers).toHaveLength(1))
  const second = two('q', { refresh: true })
  await new Promise(resolve => setTimeout(resolve, 20))
  answers[0].reject(new Error('Connection error.'))
  expect(await first).toMatchObject({ ok: false })
  await vi.waitFor(() => expect(answers).toHaveLength(2))
  answers[1].resolve(said('new'))
  expect(await second).toMatchObject({ ok: true, value: 'new' })
})

it('asked for anew in two windows, the second gets the new answer of the first, not the old one it remembers', async () => {
  const [one, two] = [await openWindow(), await openWindow()]
  chat.mockResolvedValue(said('old'))
  await one('q')
  expect(await two('q')).toMatchObject({ value: 'old' })
  const answers = slowly()
  const first = one('q', { refresh: true })
  await vi.waitFor(() => expect(answers).toHaveLength(1))
  const second = two('q', { refresh: true })
  await new Promise(resolve => setTimeout(resolve, 20))
  answers[0]('new')
  expect([await first, await second]).toMatchObject([{ value: 'new' }, { value: 'new' }])
  expect(chat).toHaveBeenCalledTimes(2)
})

it('a question too long for the model is asked again once the model has more room, and not before', async () => {
  const ask = await openWindow()
  chat.mockResolvedValue(said('read it all'))
  room.tokens = 10
  const long = 'words '.repeat(400)
  expect(await ask(long)).toMatchObject({ ok: false, error: { kind: 'context-overflow' } })
  expect(await ask(long)).toMatchObject({ ok: false, error: { kind: 'context-overflow' } })
  room.tokens = null
  expect(await ask(long)).toMatchObject({ ok: true, value: 'read it all' })
})
