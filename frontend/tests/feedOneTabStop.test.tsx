// @vitest-environment jsdom
import { useState } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useRssPanelRowsBlock } from '@/components/lego_blocks/hooks/shared/useRssPanelRowsBlock'
import { RssReadingListBlock, RssReadingSourcesBlock } from '@/components/lego_blocks/integrations/RssReadingListBlock'
import type { RssFeedItemBlock } from '@/services/lego_blocks/units/rssFeedBlock'
import { flattenRssDayRowsBlock } from '@/services/lego_blocks/units/rssRowsBlock'
import type { RssDayInboxBlock } from '@/services/lego_blocks/units/rssStoryBlock'

// Made-up stories: two sources on one day, three stories each.
const story = (feed: string, n: number) => ({ id: `${feed}::${n}`, feedId: feed, title: `${feed} ${n}`, link: `https://${feed}.example/${n}`, description: '', pubDate: '2026-12-25T06:00:00', imageUrl: null, read: false, viewedAt: null, dismissedAt: null, tags: [], keep: false, important: false }) as RssFeedItemBlock
const FEEDS = ['Garden', 'Moon'].map(feed => ({ feedId: feed, feedTitle: feed, error: null, items: [1, 2, 3].map(n => story(feed, n)) }))
const DAYS: RssDayInboxBlock[] = [{
  day: '2026-12-25', storyCount: 6, unreadCount: 6,
  sources: FEEDS.map(feed => ({ feedId: feed.feedId, feedTitle: feed.feedTitle, stories: feed.items.map(item => ({ lead: { item, feedId: feed.feedId, feedTitle: feed.feedTitle }, others: [], read: false })) })),
}]
const NONE = new Set<string>()
const opened = vi.fn()

function Feed({ articleOpen = false }: { articleOpen?: boolean }) {
  const [folded, setFolded] = useState(NONE)
  const rows = useRssPanelRowsBlock({ rows: flattenRssDayRowsBlock(DAYS, NONE, folded), feeds: FEEDS, removing: false, onPick: () => {}, onOpen: opened, articleOpen, onNavStateChange: undefined })
  return (
    <>
      <button type="button">before</button>
      <RssReadingListBlock
        days={DAYS} dayTotals={null} byTheme={false} empty="" foldedDays={NONE} toggleDayFolded={() => {}} foldedSources={folded}
        toggleSourceFolded={key => setFolded(now => (now.has(key) ? NONE : new Set([key])))} onSourceFilter={() => {}} selectedItemId={rows.selectedItemId} pendingDeleteIds={null}
        handleItemClick={rows.handleItemClick} onItemKeyDown={rows.handleItemKeyDown} registerItemButton={rows.registerItemButton} tagColors={{}} activeDigestKey={null} scrollKey="" articleOpen={articleOpen}
      />
    </>
  )
}
const stops = () => [...document.querySelectorAll<HTMLElement>('button')].filter(button => button.tabIndex === 0 && button.textContent !== 'before')
const at = () => document.activeElement?.textContent ?? ''
const press = (key: string) => fireEvent.keyDown(document.activeElement!, { key })

beforeEach(() => { opened.mockClear(); Element.prototype.scrollIntoView = () => {}; Element.prototype.scrollTo = () => {} })
afterEach(cleanup)

it('is one stop of the Tab key, wherever one is in it', () => {
  render(<Feed />, { wrapper: MemoryRouter })
  expect(stops()).toHaveLength(1)
  act(() => screen.getByText('Moon 2').closest('button')!.focus())
  expect(stops().map(stop => stop.textContent)).toEqual([expect.stringContaining('Moon 2')])
  // Folding a group takes its rows away, and the list keeps a way in.
  fireEvent.click(screen.getByText('Moon'))
  expect(stops()).toHaveLength(1)
})

it('goes on opening the next story with the arrows, and reaches the headings with them too', () => {
  render(<Feed />, { wrapper: MemoryRouter })
  act(() => stops()[0].focus())
  press('ArrowDown')
  expect(at()).toContain('Garden')
  expect(opened).not.toHaveBeenCalled()
  act(() => screen.getByText('Garden 3').closest('button')!.focus())
  press('ArrowDown')
  expect(at()).toContain('Moon 1')
  expect(opened).toHaveBeenCalledTimes(1)
  press('ArrowLeft')
  expect(at()).toMatch(/^Moon/)
  expect(document.activeElement?.getAttribute('aria-expanded')).toBe('true')
  press('End')
  expect(at()).toContain('Moon 3')
  press('Home')
  expect(document.activeElement?.getAttribute('aria-expanded')).toBe('true')
})

it('leaves the arrows to an open article', () => {
  render(<Feed articleOpen />, { wrapper: MemoryRouter })
  act(() => screen.getByText('Garden 1').closest('button')!.focus())
  for (const key of ['ArrowDown', 'ArrowLeft', 'End']) {
    expect(press(key)).toBe(true)
    expect(at()).toContain('Garden 1')
  }
  expect(stops()).toHaveLength(1)
})

it('the sources beside it are one stop as well, at the one chosen', () => {
  render(<RssReadingSourcesBlock sources={FEEDS.map(feed => ({ feedId: feed.feedId, name: feed.feedTitle, title: feed.feedTitle, unread: 3, error: null }))} chosen={['Moon']} onChange={() => {}} />)
  expect(stops().map(stop => stop.textContent)).toEqual(['Moon3'])
  act(() => stops()[0].focus())
  press('ArrowUp')
  expect(at()).toBe('Garden3')
})
