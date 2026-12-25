// @vitest-environment jsdom
// An answer that was declined or cut off is paid for once, also when the app was started again since. No call is made.
import '@/services/orchestrators/intelligenceOrch'
import '@/services/orchestrators/tabAiShapeOrch'
import { beforeEach, expect, it, vi } from 'vitest'
import { s } from '@/services/lego_blocks/units/intelligence/schemaBlock'

const disk = new Map<string, string>()
const claude = vi.fn()
const contract = {
  id: 'kept', promptVersion: 1, outputSchema: s.string(),
  // As the feed's: which article and how long it is, not what it says
  cacheKey: (input: { id: string; text: string }) => `${input.id}|${input.text.length}`,
  buildRequest: (input: { text: string }) => ({ system: 'Sum up', messages: [{ role: 'user' as const, content: input.text }], temperature: 0 }),
  finalize: (value: string) => ({ value, meta: {} }),
}
let text = 'High tide'
async function ask(options: Record<string, unknown> = {}) {
  const { runContract } = await import('@/services/orchestrators/intelligenceOrch')
  const result = await runContract(contract as never, { id: 'a', text } as never, { provider: 'claude-cli', ...options } as never)
  return result.ok ? result.value : result.error.kind
}
const startAgain = () => { vi.resetModules() }

beforeEach(() => {
  startAgain()
  disk.clear()
  claude.mockReset()
  text = 'High tide'
  vi.stubGlobal('window', Object.assign(window, { electronAPI: {
    claudeCliProbe: async () => ({ available: true, version: '2' }),
    claudeCliChat: claude,
    intelligenceCacheGet: async (task: string, key: string) => JSON.parse(disk.get(`${task}/${key}`) ?? 'null') as unknown,
    intelligenceCacheSet: async (record: { taskId: string; cacheKey: string }) => { disk.set(`${record.taskId}/${record.cacheKey}`, JSON.stringify(record)); return { ok: true } },
  } }))
})
const declined = { ok: false, error: 'can’t help with this', isAboutQuestion: true }

it('is not asked about again after a restart, until the text or the model changes', async () => {
  claude.mockResolvedValue(declined)
  expect(await ask()).toBe('empty-content')
  startAgain()
  expect(await ask()).toBe('empty-content')
  expect(claude).toHaveBeenCalledTimes(1)
  claude.mockResolvedValue({ ok: true, content: 'Noon.' })
  // As long as the one before
  text = 'Low tides'
  expect(await ask()).toBe('Noon.')
  text = 'High tide'
  expect(await ask({ model: 'opus' })).toBe('Noon.')
  expect(claude).toHaveBeenCalledTimes(3)
})

it('is asked about again when a person asks, and their answer is the one from then on', async () => {
  claude.mockResolvedValue(declined)
  await ask()
  startAgain()
  claude.mockResolvedValue({ ok: true, content: 'Noon.' })
  expect(await ask({ priority: 'interactive' })).toBe('Noon.')
  startAgain()
  expect(await ask()).toBe('Noon.')
  expect(claude).toHaveBeenCalledTimes(2)
})

it.each([
  ['a usage limit', { ok: false, error: 'Request rejected (429)', httpStatus: 429 }],
  ['no network', { ok: false, error: 'Connection error.' }],
  ['a late answer', { ok: false, error: 'timeout after 60000ms' }],
])('%s is no answer: it is asked again', async (_what, failure) => {
  claude.mockResolvedValue(failure)
  await ask()
  startAgain()
  claude.mockResolvedValue({ ok: true, content: 'Noon.' })
  expect(await ask()).toBe('Noon.')
})
