// @vitest-environment jsdom
// A day's topics are sorted by whichever window or Mac gets to it: none puts away what another sorted.
import { expect, it, vi } from 'vitest'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

const DAY = '2026-01-05'
const FILE = `.thinking-space/rss-topics/${DAY}.json`
const runContract = vi.fn()
vi.mock('@/services/orchestrators/intelligenceOrch', () => ({ runContract }))

/** The app in a window of its own, on the same vault. */
async function openWindow(fs: ReturnType<typeof createMemoryVaultFsBlock>['fs']) {
  vi.resetModules()
  const { setVaultFSInstance } = await import('@/services/lego_blocks/integrations/fsBlock')
  setVaultFSInstance(fs)
  return import('@/services/orchestrators/rssTopicOrch')
}
const story = (id: string) => ({ id, title: id, link: '', feedId: 'f' }) as never
const sorted = (...names: string[]) => ({ ok: true, model: 'm', value: names.map((name, i) => ({ n: i + 1, kind: 'subject', name })) })
const topicsIn = (text: string) => (JSON.parse(text) as { topics: Array<{ name: string; members: string[] }> }).topics.map(({ name, members }) => [name, members])

it('what two windows sort at once is all kept, each story in one topic', async () => {
  const vault = createMemoryVaultFsBlock()
  const one = await openWindow(vault.fs)
  const two = await openWindow(vault.fs)
  await Promise.all([one.loadRssTopicsOrch(DAY), two.loadRssTopicsOrch(DAY)])
  runContract.mockResolvedValueOnce(sorted('Chips'))
  await one.runRssTopicSortPassOrch([story('a')], 'ollama' as never, () => {}, DAY)
  runContract.mockResolvedValueOnce(sorted('Semiconductors', 'Rates'))
  await two.runRssTopicSortPassOrch([story('a'), story('b')], 'ollama' as never, () => {}, DAY)
  expect(topicsIn(vault.files.get(FILE)!)).toEqual([['Chips', ['a']], ['Rates', ['b']]])
})

it('a phone left open shows what the Mac sorted since, when it is looked at again', async () => {
  const vault = createMemoryVaultFsBlock()
  const mac = await openWindow(vault.fs)
  const phone = await openWindow(vault.fs)
  await phone.loadRssTopicsOrch(DAY)
  const changed = vi.fn()
  const stop = phone.subscribeRssTopicsOrch(changed)
  runContract.mockResolvedValueOnce(sorted('Chips'))
  await mac.runRssTopicSortPassOrch([story('a')], 'ollama' as never, () => {}, DAY)
  document.dispatchEvent(new Event('visibilitychange'))
  await vi.waitFor(() => expect(phone.readRssTopicsOrch(DAY).topics.map(t => t.name)).toEqual(['Chips']))
  expect(changed).toHaveBeenCalledTimes(1)
  // The same again draws nothing
  const before = phone.readRssTopicsOrch(DAY)
  document.dispatchEvent(new Event('visibilitychange'))
  await new Promise(resolve => setTimeout(resolve, 20))
  expect(phone.readRssTopicsOrch(DAY)).toBe(before)
  stop()
})
