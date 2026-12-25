// @vitest-environment jsdom
import { act, cleanup, render, renderHook, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { RssFeedItemBlock, RssFeedResultBlock } from '@/services/lego_blocks/units/rssFeedBlock'

const store = vi.hoisted(() => ({ feeds: [] as unknown[], asked: [] as string[] }))
vi.mock('@/components/lego_blocks/hooks/shared/useRssFeedsBlock', () => {
  const sessionReadIds = new Set<string>()
  return { useRssFeedsBlock: () => ({ feeds: store.feeds, preferences: null, sessionReadIds }) }
})
vi.mock('@/services/orchestrators/rssTopicOrch', () => ({
  loadRssTopicsOrch: async (day: string) => { store.asked.push(day) },
  readRssTopicsOrch: (day: string) => ({ day, topics: [], outside: [] }),
  subscribeRssTopicsOrch: () => () => undefined,
}))
import { useRssPanelListBlock } from '@/components/lego_blocks/hooks/shared/useRssPanelListBlock'
import { NearEndBlock } from '@/components/lego_blocks/units/ui/NearEndBlock'

const at = (day: number, hour = 12) => new Date(2026, 11, day, hour).toISOString()
const item = (id: string, day: number, more: Partial<RssFeedItemBlock> = {}) => ({ id, title: `Made-up ${id} ${id}`, link: `https://a.example/${id}`, pubDate: at(day), description: '', read: false, content: 'x'.repeat(4000), ...more }) as RssFeedItemBlock
const feed = (feedId: string, items: RssFeedItemBlock[]) => ({ feedId, feedTitle: feedId, items }) as unknown as RssFeedResultBlock
const choices = (groupBy: 'sources' | 'themes' = 'sources') => ({ readableTab: 'readable', unreadOnly: false, sourceFilter: [], groupBy }) as unknown as Parameters<typeof useRssPanelListBlock>[0]['choices']
const open = (options: { day?: string | null; removing?: boolean; by?: 'themes' } = {}) => {
  const chosen = choices(options.by)
  return renderHook(() => useRssPanelListBlock({ reading: true, day: options.day ?? null, removing: options.removing ?? false, choices: chosen }))
}
type Shown = ReturnType<typeof open>['result']
const days = (result: Shown) => result.current.dayInbox.map(({ day }) => Number(day.slice(-2)))
const placesOf = (result: Shown, id: string) => result.current.dayInbox.flatMap(({ day, sources }) => sources.flatMap(source => source.stories).filter(story => [story.lead, ...story.others].some(copy => copy.item.id === id)).map(() => Number(day.slice(-2))))

beforeEach(() => {
  store.asked = []
  store.feeds = [feed('one', [18, 17, 16, 15, 14, 12].map(day => item(`n${day}`, day)))]
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

it('draws older days only as one scrolls to them', () => {
  const { result } = open()
  expect(days(result)).toEqual([18, 17])
  act(() => result.current.reached.reachMore())
  expect(days(result)).toEqual([18, 17, 16, 15])
  act(() => result.current.reached.reachMore())
  expect(days(result)).toEqual([18, 17, 16, 15, 14, 12])
  expect(result.current.reached.later).toEqual([])
})

it('goes straight to a day, and shows every day while read articles are being picked', () => {
  const { result } = open()
  act(() => result.current.reached.reach('2026-12-15'))
  expect(days(result)).toEqual([18, 17, 16, 15, 14])
  expect(days(open({ removing: true }).result)).toEqual([18, 17, 16, 15, 14, 12])
  expect(days(open({ day: '2026-12-15' }).result)).toEqual([15])
})

it('asks for no topics of a day nobody has reached', () => {
  const { result } = open({ by: 'themes' })
  expect([...new Set(store.asked)]).toEqual(['2026-12-18', '2026-12-17'])
  act(() => result.current.reached.reachMore())
  expect([...new Set(store.asked)]).toEqual(['2026-12-18', '2026-12-17', '2026-12-16', '2026-12-15'])
})

it('has an article on one day only, the same one however far one has scrolled', () => {
  // The same article: today through one feed, and earlier, which makes it the lead, through another.
  const link = 'https://a.example/same'
  store.feeds = [
    feed('one', [item('n18', 18), item('late', 18, { link }), item('n17', 17), item('n16', 16), item('n15', 15)]),
    feed('two', [item('early', 12, { link })]),
  ]
  const { result } = open()
  expect(days(result)).toEqual([18, 17])
  expect(placesOf(result, 'late')).toEqual([])
  act(() => result.current.reached.reachMore())
  expect(placesOf(result, 'late')).toEqual([])
  act(() => result.current.reached.reachMore())
  expect(placesOf(result, 'late')).toEqual([12])
  expect(placesOf(result, 'early')).toEqual([12])
})

it('looks again after each part whether the end is still near', () => {
  const near: Array<() => void> = []
  vi.stubGlobal('IntersectionObserver', class {
    constructor(callback: (entries: Array<{ isIntersecting: boolean }>) => void) { near.push(() => callback([{ isIntersecting: true }])) }
    observe() {} disconnect() {}
  })
  const [first, second] = [vi.fn(), vi.fn()]
  const { rerender } = render(<><p>list</p><NearEndBlock onNear={first} /></>)
  near[0]()
  rerender(<><p>list</p><NearEndBlock onNear={second} /></>)
  near[1]()
  expect([near.length, first.mock.calls.length, second.mock.calls.length]).toEqual([2, 1, 1])
  expect(screen.getByText('list')).toBeTruthy()
})
