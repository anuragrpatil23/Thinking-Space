// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RssFeedItemBlock, RssFeedResultBlock } from '@/services/lego_blocks/units/rssFeedBlock'
import { useRssRemovalBlock } from '@/components/lego_blocks/hooks/shared/useRssRemovalBlock'
import { rssItemRemovableBlock, rssRemovalPicksBlock } from '@/services/lego_blocks/units/rssRemovalBlock'

// "Remove read articles" on made-up feeds: only what the list can show may go.

const store = vi.hoisted(() => ({ state: {} as Record<string, unknown>, remove: vi.fn() }))
vi.mock('@/components/lego_blocks/hooks/shared/useRssFeedsBlock', () => {
  const none = () => {}
  return {
    useRssFeedsBlock: () => store.state, removeRssItemsBlock: store.remove,
    forgetRssItemBlock: none, markAllRssItemsReadBlock: none, markRssItemViewedBlock: none, markRssItemsReadBlock: none, replaceRssItemBlock: none,
    setRssItemsReadBlock: none, toggleRssItemSavedBlock: none, toggleRssItemTagBlock: none, unmarkRssItemReadBlock: none,
  }
})
vi.mock('@/services/orchestrators/rssTopicOrch', () => ({
  loadRssTopicsOrch: async () => {}, readRssTopicsOrch: (day: string) => ({ day, topics: [], skipped: [] }), subscribeRssTopicsOrch: () => () => {},
}))
const { default: RssFeedPanelBlock } = await import('@/components/lego_blocks/integrations/RssFeedPanelBlock')

const DAY = '2026-12-17'
const WALL = 'https://www.wsj.com/'
const item = (feedId: string, id: string, title: string, over: Partial<RssFeedItemBlock> = {}): RssFeedItemBlock => ({
  id: `${feedId}::${id}`, feedId, title, link: `https://${feedId}.example/${id}`, description: '', pubDate: `${DAY}T12:00:00`, imageUrl: null,
  read: true, viewedAt: null, dismissedAt: null, tags: [], keep: false, important: false, ...over,
})
const feeds: RssFeedResultBlock[] = [
  { feedId: 'alpha', feedTitle: 'Alpha', error: null, items: [
    item('alpha', 'read', 'Volcano wakes beneath Iceland'), item('alpha', 'unread', 'Bakers strike over flour prices', { read: false }),
    item('alpha', 'kept', 'Glacier survey finds hidden lake', { keep: true }), item('alpha', 'star', 'Telescope mirror polished at last', { important: true }),
    item('alpha', 'tagged', 'Ferry timetable redrawn for winter', { tags: ['share'] }), item('alpha', 'old', 'Yesterday only in the archive', { pubDate: '2026-12-16T12:00:00' }),
    item('alpha', 'wall', 'Paywalled teaser about copper', { link: `${WALL}copper` }),
  ] },
  { feedId: 'beta', feedTitle: 'Beta', error: null, items: [
    item('beta', 'read', 'Orchard robots pick first apples'), item('beta', 'copy', 'Volcano wakes beneath Iceland', { link: 'https://alpha.example/read' }),
  ] },
]
const IDS = { alpha: 'alpha::read', beta: 'beta::read', copy: 'beta::copy' }

function show(props: Record<string, unknown> = {}) {
  const ui = (over: Record<string, unknown> = {}) => (
    <MemoryRouter><RssFeedPanelBlock appearance="reading" day={DAY} onOpenArticle={() => {}} onClose={() => {}} {...props} {...over} /></MemoryRouter>
  )
  const view = render(ui())
  return { change: (over: Record<string, unknown>) => view.rerender(ui(over)) }
}
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const story = (title: RegExp) => screen.getAllByRole('button', { name: title })[0]
const start = async () => { fireEvent.click(button('Remove read articles')); await screen.findByText(/picked|No read story|selected/) }
const confirm = () => fireEvent.click(button(/^Remove \d+$/))
const removed = () => [...(store.remove.mock.calls[0]?.[0] as string[] ?? [])].sort()
const source = (name: RegExp) => fireEvent.click(screen.getByRole('group', { name: 'Sources' }).querySelectorAll('button')[name.test('All') ? 0 : name.test('Alpha') ? 1 : 2])

beforeEach(() => {
  localStorage.clear()
  store.remove.mockClear()
  Element.prototype.scrollIntoView = () => {}
  Element.prototype.scrollTo = () => {}
  globalThis.IntersectionObserver ??= class { observe() {} disconnect() {} } as unknown as typeof IntersectionObserver
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver
  store.state = {
    feeds, preferences: { schemaVersion: 2, feeds: feeds.map(f => ({ id: f.feedId, title: f.feedTitle, url: '', inMergedViews: 'show' })), groups: [], presetTags: [], tagColors: {} },
    loading: false, refreshing: false, loadingFeedIds: new Set(), sessionReadIds: new Set(), hasFeedsConfigured: true, refresh: () => {},
  }
})
afterEach(cleanup)

describe('what may be removed', () => {
  it('is read, and neither kept, important nor tagged', () => {
    expect(feeds[0].items.filter(rssItemRemovableBlock).map(i => i.id)).toEqual(['alpha::read', 'alpha::old', 'alpha::wall'])
  })

  it('drops a pick that was kept since, unless it was picked by hand, and one that left the list', () => {
    const kept = item('alpha', 'a', 'A', { keep: true })
    expect([...rssRemovalPicksBlock([kept], new Set([kept.id, 'gone']), new Set())]).toEqual([])
    expect([...rssRemovalPicksBlock([kept], new Set([kept.id]), new Set([kept.id]))]).toEqual([kept.id])
  })
})

it('another scope (source, side or day) ends a removal in the same render', () => {
  const { result, rerender } = renderHook(({ scope }) => useRssRemovalBlock(scope), { initialProps: { scope: 'day|readable' } })
  act(() => result.current.start())
  expect(result.current.active).toBe(true)
  rerender({ scope: 'day|other' })
  expect(result.current.active).toBe(false)
  rerender({ scope: 'day|readable' })
  expect(result.current.active).toBe(false)
})

describe('removing read articles', () => {
  it('takes every source with All, of this day and this side only', async () => {
    show(); await start(); confirm()
    expect(removed()).toEqual([IDS.alpha, IDS.beta, IDS.copy].sort())
  })

  it('keeps to the chosen source, copies in other feeds included', async () => {
    show(); source(/Alpha/); await start(); confirm()
    expect(removed()).toEqual([IDS.alpha])
  })

  it('keeps to several chosen sources', async () => {
    localStorage.setItem('ltm-rss-source-filter', '["alpha","beta"]')
    show(); await start(); confirm()
    expect(removed()).toEqual([IDS.alpha, IDS.beta, IDS.copy].sort())
  })

  it('follows the Other side', async () => {
    show(); fireEvent.click(button('Other')); await start(); confirm()
    expect(removed()).toEqual(['alpha::wall'])
  })

  it('shows the read stories Unread hides, and hides them again after', async () => {
    localStorage.setItem('ltm-rss-unread-only', '1')
    show(); source(/Alpha/)
    expect(screen.queryByText('Volcano wakes beneath Iceland')).toBeNull()
    await start()
    expect(await screen.findByText('Volcano wakes beneath Iceland')).toBeTruthy()
    fireEvent.click(button('Cancel'))
    await waitFor(() => expect(screen.queryByText('Volcano wakes beneath Iceland')).toBeNull())
    expect(button('Unread').getAttribute('aria-pressed')).toBe('true')
    expect(store.remove).not.toHaveBeenCalled()
  })

  it('says on a folded group how many in it go', async () => {
    localStorage.setItem('ltm-rss-folded-sources', JSON.stringify([`${DAY}|alpha`]))
    show(); source(/Alpha/); await start()
    expect(screen.queryByText('Volcano wakes beneath Iceland')).toBeNull()
    expect(screen.getByText('1 will go')).toBeTruthy()
  })

  it('a click keeps a story; a copy of it goes or stays on its own, and the row says so', async () => {
    show(); await start()
    expect(screen.getByText('1 copy goes')).toBeTruthy()
    fireEvent.click(story(/Volcano wakes/)); fireEvent.click(story(/Orchard robots/)); confirm()
    expect(removed()).toHaveLength(1)
  })

  it.each([
    ['source', () => source(/Beta/), {}],
    ['day', () => {}, { day: '2026-12-16' }],
  ])('another %s ends it with nothing removed', async (_what, act, props) => {
    const view = show(); await start(); act(); view.change(props)
    await waitFor(() => expect(button('Remove read articles')).toBeTruthy())
    expect(screen.queryByText(/picked/)).toBeNull()
    expect(store.remove).not.toHaveBeenCalled()
  })

  it('says so when there is nothing it may take', async () => {
    show({ day: '2026-12-15' }); await start()
    expect(screen.getByText(/No read story here to remove/)).toBeTruthy()
    expect((button(/^Remove$/) as HTMLButtonElement).disabled).toBe(true)
  })

  it('the iPhone panel follows the same rule', async () => {
    localStorage.setItem('ltm-rss-source-filter', '["alpha"]')
    show({ appearance: 'native' })
    fireEvent.click(button('Filter and view')); fireEvent.click(await screen.findByText('Remove read articles'))
    await screen.findByText('1 will go')
    fireEvent.click(button('Remove')); expect(removed()).toEqual([IDS.alpha])
  })

  it('on the iPhone the list stands where the cards were; the cards are back after', async () => {
    localStorage.setItem('ltm-rss-phone-view', 'timeline')
    show({ appearance: 'native' })
    fireEvent.click(button('Filter and view')); fireEvent.click(await screen.findByText('Remove read articles'))
    await screen.findAllByText(/will go/)
    fireEvent.click(button('Cancel'))
    await waitFor(() => expect(screen.queryAllByRole('article').length).toBeGreaterThan(0))
  })

  it('on the iPhone another view chosen meanwhile ends it: no picking without its answers', async () => {
    show({ appearance: 'native' })
    fireEvent.click(button('Filter and view')); fireEvent.click(await screen.findByText('Remove read articles'))
    await screen.findAllByText(/will go/)
    fireEvent.click(button('Filter and view')); fireEvent.click(await screen.findByText('Cards'))
    await waitFor(() => expect(screen.queryAllByRole('article').length).toBeGreaterThan(0))
    fireEvent.click(button('Filter and view')); fireEvent.click(await screen.findByText('List'))
    expect(screen.queryByText(/will go/)).toBeNull()
    expect(store.remove).not.toHaveBeenCalled()
  })
})
