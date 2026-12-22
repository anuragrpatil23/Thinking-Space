// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import type { RssFeedItemBlock } from '@/services/lego_blocks/units/rssFeedBlock'

// A story open in the reader when the AI finishes reading it.

const opened: RssFeedItemBlock = {
  id: 'made-up::a', feedId: 'made-up', title: 'A story', link: 'https://news.example/a', description: 'Teaser.', pubDate: '2026-12-22T01:30:00', imageUrl: null,
  read: false, viewedAt: null, dismissedAt: null, tags: [], keep: false, important: false,
}
vi.mock('@/services/orchestrators/rssFeedOrch', () => ({
  readRssFeedPreferencesOrch: async () => ({ feeds: [{ id: 'made-up', url: 'https://news.example/feed', title: 'Made up' }], presetTags: [], tagColors: {} }),
  fetchAndParseRssFeedOrch: async () => ({ feedId: 'made-up', feedTitle: 'Made up', items: [opened], error: null }),
  markRssItemViewedOrch: async () => {}, markRssItemsReadOrch: async () => {}, setRssItemsReadStateOrch: async () => {}, removeRssItemsOrch: async () => {},
  unmarkRssItemReadOrch: async () => {}, updateRssItemMetaOrch: async () => {}, moveRssArticleToVaultOrch: async () => '', setRssItemFullTextOrch: async () => {},
}))
const { loadRssFeedsBlock, replaceRssItemBlock } = await import('@/components/lego_blocks/hooks/shared/useRssFeedsBlock')
const { default: RssArticleViewBlock } = await import('@/components/lego_blocks/integrations/RssArticleViewBlock')

afterEach(cleanup)

it('shows a summary written while it is open, and does not write its older copy back over it', async () => {
  window.matchMedia ??= (() => ({ matches: false, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
  Element.prototype.scrollTo = () => {}
  await act(() => loadRssFeedsBlock())
  const update = vi.fn()
  render(<MemoryRouter><RssArticleViewBlock item={opened} onClose={() => {}} onItemUpdate={update} onMoved={() => {}} appearance="reading" /></MemoryRouter>)
  expect(screen.queryByText('AI read')).toBeNull()

  const aiSummary = { text: '- First point.\n- Second point.', model: 'm', version: 1, at: '2026-12-22T10:35:05Z' }
  act(() => replaceRssItemBlock({ ...opened, aiSummary }))
  expect(screen.getByText('AI read')).toBeTruthy()
  expect(screen.getByText('First point.')).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: 'Mark as important' }))
  expect(update).toHaveBeenLastCalledWith(expect.objectContaining({ important: true, aiSummary }))
})
