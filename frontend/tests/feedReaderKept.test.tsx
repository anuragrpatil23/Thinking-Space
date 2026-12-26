// @vitest-environment jsdom
// An iPad's window made narrow with an article open: the same reader goes on, and is not made anew at its top. On a
// phone the list stays under the article, so Back finds it where it was.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useEffect } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ mode: 'tablet', made: 0, lists: 0, hasFeeds: true }))
vi.mock('@/components/lego_blocks/hooks/shared/useUILayoutBlock', () => ({ useUILayoutBlock: () => ({ layout: { surface: 'capacitor-ios', mode: env.mode } }) }))
vi.mock('@/components/lego_blocks/hooks/shared/useRssFeedsBlock', () => ({ useRssFeedsBlock: () => ({ feeds: [], preferences: null, hasFeedsConfigured: env.hasFeeds }) }))
vi.mock('@/components/lego_blocks/integrations/RssFeedPanelBlock', () => ({
  default: function List({ onOpenArticle }: { onOpenArticle: (...all: unknown[]) => void }) {
    useEffect(() => { env.lists += 1 }, [])
    return <button onClick={() => onOpenArticle({ id: 'a', feedId: 'f' }, () => {}, () => {}, [], {})}>Open</button>
  },
}))
vi.mock('@/components/lego_blocks/integrations/RssArticleViewBlock', () => ({
  default: function Reader({ onClose }: { onClose: () => void }) {
    useEffect(() => { env.made += 1 }, [])
    return <button onClick={onClose}>The article</button>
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
  expect(screen.queryByRole('button', { name: 'Open' })).toBeNull()
  env.mode = 'tablet'
  rerender(page())
  expect(screen.getByText('The article')).toBe(reader)
  expect(screen.getByRole('button', { name: 'Open' })).toBeTruthy()
  expect(env.made).toBe(1)
})

it('leaves the list as it was under an article on the phone, out of reach', () => {
  env.mode = 'phone'
  env.lists = 0
  render(<MemoryRouter><FeedOrch /></MemoryRouter>)
  const list = screen.getByText('Open')
  fireEvent.click(list)
  expect(screen.queryByRole('button', { name: 'Open' })).toBeNull()
  expect(list.closest<HTMLElement>('[data-ltm-place-hidden]')?.inert).toBe(true)
  fireEvent.click(screen.getByText('The article'))
  expect(screen.getByRole('button', { name: 'Open' })).toBe(list)
  expect(env.lists).toBe(1)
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
