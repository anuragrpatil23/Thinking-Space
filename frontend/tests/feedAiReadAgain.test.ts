// @vitest-environment jsdom
// An article the AI could make nothing of: left alone by the reader itself, asked for again when a person presses.
import { beforeEach, expect, it, vi } from 'vitest'
import type { RssFeedPreferencesBlock, RssFeedResultBlock } from '@/services/lego_blocks/units/rssFeedBlock'
import { runFeedAiNextOrch } from '@/services/orchestrators/rssAiReadOrch'

const runContract = vi.hoisted(() => vi.fn())
const topicsAgain = vi.hoisted(() => vi.fn(async () => {}))
vi.mock('@/services/orchestrators/intelligenceOrch', () => ({ runContract }))
vi.mock('@/services/lego_blocks/integrations/fsBlock', () => ({ isElectron: () => true }))
vi.mock('@/services/lego_blocks/integrations/feedAiReaderSettingBlock', () => ({ readFeedAiReaderBlock: () => ({ on: true }), subscribeFeedAiReaderBlock: () => () => {} }))
vi.mock('@/services/lego_blocks/integrations/intelligence/providerRegistryBlock', () => ({ resolveProviderBlock: () => ({ id: 'claude-cli' }) }))
vi.mock('@/services/orchestrators/rssFeedOrch', () => ({ setRssItemAiSummaryOrch: async () => {} }))
vi.mock('@/services/orchestrators/rssTopicOrch', () => ({
  askRssTopicsAgainOrch: topicsAgain, loadRssTopicsOrch: async () => {}, readAskedRssTopicsDayOrch: () => null, rssOutsideItemsOrch: () => [],
  rssTopicsWorkOrch: () => ({ unsorted: [], themes: [], outside: [], cards: [], notes: 0 }),
}))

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
  expect(topicsAgain).not.toHaveBeenCalled()
  runContract.mockResolvedValue({ ok: true, value: { text: 'High tide at noon' }, model: 'haiku' })
  await runFeedAiNextOrch(feeds, preferences, onRead, true)
  expect(runContract).toHaveBeenCalledTimes(2)
  // What was useless before is only asked anew for a person (uselessAnswersBlock)
  expect(runContract.mock.lastCall![2]).toMatchObject({ priority: 'interactive' })
  expect(onRead).toHaveBeenCalledTimes(1)
  // And the stories a batch of topics had set aside
  expect(topicsAgain).toHaveBeenCalledTimes(1)
})

it('a press is the person\'s own asking, also for an article that failed before the app was started', async () => {
  runContract.mockResolvedValue({ ok: true, value: { text: 'High tide at noon' }, model: 'haiku' })
  await runFeedAiNextOrch(feeds.map(feed => ({ ...feed, items: [{ ...item, id: 'f::2' }] })) as never, preferences, vi.fn(), true)
  expect(runContract.mock.lastCall![2]).toMatchObject({ priority: 'interactive' })
})
