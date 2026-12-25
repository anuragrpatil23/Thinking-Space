// @vitest-environment jsdom
// An iPad's window made narrow with an article open: the same reader goes on, and is not made anew at its top.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useEffect } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ mode: 'tablet', made: 0, hasFeeds: true }))
vi.mock('@/components/lego_blocks/hooks/shared/useUILayoutBlock', () => ({ useUILayoutBlock: () => ({ layout: { surface: 'capacitor-ios', mode: env.mode } }) }))
vi.mock('@/components/lego_blocks/hooks/shared/useRssFeedsBlock', () => ({ useRssFeedsBlock: () => ({ feeds: [], preferences: null, hasFeedsConfigured: env.hasFeeds }) }))
vi.mock('@/components/lego_blocks/integrations/RssFeedPanelBlock', () => ({
  default: ({ onOpenArticle }: { onOpenArticle: (...all: unknown[]) => void }) => <button onClick={() => onOpenArticle({ id: 'a', feedId: 'f' }, () => {}, () => {}, [], {})}>Open</button>,
}))
vi.mock('@/components/lego_blocks/integrations/RssArticleViewBlock', () => ({
  default: function Reader() {
    useEffect(() => { env.made += 1 }, [])
    return <p>The article</p>
  },
}))
import FeedOrch from '@/components/orchestrators/FeedOrch'

afterEach(cleanup)

it('keeps the reader from wide to narrow and back; narrow, it is alone on the screen', async () => {
  const page = () => <MemoryRouter><FeedOrch /></MemoryRouter>
  const { rerender } = render(page())
  await act(async () => { fireEvent.click(screen.getByText('Open')) })
  const reader = screen.getByText('The article')
  env.mode = 'phone'
  rerender(page())
  expect(screen.getByText('The article')).toBe(reader)
  expect(screen.queryByText('Open')).toBeNull()
  env.mode = 'tablet'
  rerender(page())
  expect(screen.getByText('The article')).toBe(reader)
  expect(screen.getByText('Open')).toBeTruthy()
  expect(env.made).toBe(1)
})

it('says to pick an article only where there is a list to pick from', () => {
  env.mode = 'desktop'
  const page = () => <MemoryRouter><FeedOrch /></MemoryRouter>
  const { rerender } = render(page())
  expect(screen.getByText('Pick an article on the left')).toBeTruthy()
  env.hasFeeds = false
  rerender(page())
  expect(screen.queryByText('Pick an article on the left')).toBeNull()
})
