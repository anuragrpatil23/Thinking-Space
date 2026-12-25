// @vitest-environment jsdom
// An article the AI could make nothing of: left alone by the reader itself, asked for again when a person presses.
import { beforeEach, expect, it, vi } from 'vitest'
import type { RssFeedPreferencesBlock, RssFeedResultBlock } from '@/services/lego_blocks/units/rssFeedBlock'

const runContract = vi.hoisted(() => vi.fn())
vi.mock('@/services/orchestrators/intelligenceOrch', () => ({ runContract }))
vi.mock('@/services/lego_blocks/integrations/fsBlock', () => ({ isElectron: () => true }))
vi.mock('@/services/lego_blocks/integrations/feedAiReaderSettingBlock', () => ({ readFeedAiReaderBlock: () => ({ on: true }), subscribeFeedAiReaderBlock: () => () => {} }))
vi.mock('@/services/lego_blocks/integrations/intelligence/providerRegistryBlock', () => ({ resolveProviderBlock: () => ({ id: 'claude-cli' }) }))
vi.mock('@/services/orchestrators/rssFeedOrch', () => ({ setRssItemAiSummaryOrch: async () => {} }))
vi.mock('@/services/orchestrators/rssTopicOrch', () => ({
  loadRssTopicsOrch: async () => {}, readAskedRssTopicsDayOrch: () => null, rssOutsideItemsOrch: () => [],
  rssTopicsWorkOrch: () => ({ unsorted: [], themes: [], outside: [], cards: [], notes: 0 }),
}))
const { runFeedAiNextOrch } = await import('@/services/orchestrators/rssAiReadOrch')

const item = { id: 'f::1', feedId: 'f', title: 'The tide', description: 'High at noon.', pubDate: new Date().toISOString() }
const feeds = [{ feedId: 'f', feedTitle: 'Harbour', items: [item] }] as unknown as RssFeedResultBlock[]
const preferences = { feeds: [], groups: [] } as unknown as RssFeedPreferencesBlock
beforeEach(() => { localStorage.clear(); runContract.mockReset() })

it('is not asked for again by itself, and is when a person presses, as theirs', async () => {
  runContract.mockResolvedValue({ ok: false, error: { kind: 'empty-content', message: 'Nothing usable' } })
  const onRead = vi.fn()
  await runFeedAiNextOrch(feeds, preferences, onRead)
  await runFeedAiNextOrch(feeds, preferences, onRead)
  expect(runContract).toHaveBeenCalledTimes(1)
  runContract.mockResolvedValue({ ok: true, value: { text: 'High tide at noon' }, model: 'haiku' })
  await runFeedAiNextOrch(feeds, preferences, onRead, true)
  expect(runContract).toHaveBeenCalledTimes(2)
  // What was useless before is only asked anew for a person (intelligenceOrch, uselessAnswers)
  expect(runContract.mock.lastCall![2]).toMatchObject({ priority: 'interactive' })
  expect(onRead).toHaveBeenCalledTimes(1)
})
