// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { RssFeedItemBlock, RssFeedResultBlock } from '@/services/lego_blocks/units/rssFeedBlock'
vi.mock('@/components/lego_blocks/units/RssItemAnnotationMarksBlock', () => ({ default: () => null }))
import RssTimelineBlock from '@/components/lego_blocks/integrations/RssTimelineBlock'

// The feed as cards, on made-up feeds: what is seen and marked, what stays in the list, and where the reader is.

const item = (feedId: string, n: number, over: Partial<RssFeedItemBlock> = {}): RssFeedItemBlock => ({
  id: `${feedId}::${n}`, feedId, title: `${feedId} story ${n}`, link: `https://${feedId}.example/${n}`, description: '', imageUrl: null,
  pubDate: `2026-12-${String(17 - Math.floor(n / 10)).padStart(2, '0')}T${String(20 - (n % 10)).padStart(2, '0')}:00:00`,
  read: false, viewedAt: null, dismissedAt: null, tags: [], keep: false, important: false, ...over,
})
const feeds: RssFeedResultBlock[] = [
  { feedId: 'alpha', feedTitle: 'Alpha', error: null, items: Array.from({ length: 40 }, (_, n) => item('alpha', n, n === 1 ? { read: true } : {})) },
  { feedId: 'beta', feedTitle: 'Beta', error: 'The site did not answer', items: [] },
]
const calls = { onRefresh: vi.fn(), onOpen: vi.fn(), onViewed: vi.fn(), onMarkRead: vi.fn(), onUnmarkRead: vi.fn(), onToggleSaved: vi.fn() }
const ANCHOR = 'ltm-rss-timeline-anchor'
let watching: { node: Element; tell: (ratio: number) => void }[] = []

const last = <T,>(list: T[]): T => list[list.length - 1]
const show = () => render(<RssTimelineBlock feeds={feeds} loadingFeedIds={new Set()} refreshing={false} {...calls} />).container.firstElementChild as HTMLElement
const titles = () => screen.getAllByRole('heading', { level: 3 }).map(heading => heading.textContent)
const card = (n: number) => screen.getByText(`alpha story ${n}`).closest('article')!
const see = (n: number, ratio = 1) => act(() => last(watching.filter(one => one.node === card(n))).tell(ratio))
const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms) })

beforeEach(() => {
  vi.useFakeTimers()
  sessionStorage.clear()
  watching = []
  Object.values(calls).forEach(call => call.mockReset())
  vi.stubGlobal('IntersectionObserver', class {
    constructor(private tell: (entries: unknown[]) => void) {}
    observe(node: Element) { watching.push({ node, tell: ratio => this.tell([{ isIntersecting: ratio > 0, intersectionRatio: ratio }]) }) }
    disconnect() {}
  })
  // Each card is 100 high, one under the other, moved by the list's scroll
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const at = [...document.querySelectorAll('article')].findIndex(one => one === this || this.parentElement?.contains(one) && this.nextElementSibling === one)
    const top = at < 0 ? 0 : at * 100 - (document.querySelector('.overflow-y-auto')?.scrollTop ?? 0)
    return { top, bottom: top + 100, left: 0, right: 0, width: 0, height: 100 } as DOMRect
  })
  Element.prototype.scrollTo = function (this: Element, to?: unknown) { this.scrollTop = (to as { top: number }).top }
})
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

it('shows a first dozen of what is unread, newest first, and says which feed failed', () => {
  show()
  expect(titles()).toEqual([0, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(n => `alpha story ${n}`))
  expect(screen.getByText("Beta didn't load")).toBeTruthy()
  act(() => last(watching).tell(1))
  expect(titles()).toHaveLength(20)
})

it('a card is seen after 0.9 seconds on the screen, not when it passes by', () => {
  show()
  see(0); wait(500); see(0, 0); wait(900)
  expect(calls.onViewed).not.toHaveBeenCalled()
  see(0); wait(900)
  expect(calls.onViewed.mock.calls.map(([one]) => one.id)).toEqual(['alpha::0'])
  expect(titles()[0]).toBe('alpha story 0')
})

it('a list that redraws while a card is looked at, or was just marked, loses neither', () => {
  const list = () => <RssTimelineBlock feeds={[...feeds]} loadingFeedIds={new Set()} refreshing={false} {...calls} onViewed={one => calls.onViewed(one)} onMarkRead={some => calls.onMarkRead(some)} />
  const view = render(list())
  see(0); wait(500); view.rerender(list()); wait(400)
  expect(calls.onViewed.mock.calls.map(([one]) => one.id)).toEqual(['alpha::0'])
  const press = (n: number) => fireEvent.click(within(card(n)).getByRole('button', { name: /^Mark read/ }))
  press(3); wait(200); view.rerender(list()); wait(200)
  expect(calls.onMarkRead).toHaveBeenCalledTimes(1)
  press(4); view.unmount()
  expect(calls.onMarkRead).toHaveBeenLastCalledWith([feeds[0].items[4]])
})

it('Mark read waits a moment, a second press takes it back, a later one makes it unread', () => {
  show()
  const press = () => fireEvent.click(within(card(3)).getByRole('button', { name: /^Mark read|^Read/ }))
  press(); wait(200); press(); wait(1000)
  expect(calls.onMarkRead).not.toHaveBeenCalled()
  press(); wait(400)
  expect(calls.onMarkRead).toHaveBeenCalledWith([feeds[0].items[3]])
  press()
  expect(calls.onUnmarkRead).toHaveBeenCalledWith(feeds[0].items[3])
})

it('several are picked and marked read together', () => {
  show()
  fireEvent.click(screen.getByRole('button', { name: 'Select articles' }))
  fireEvent.click(screen.getByText('alpha story 2')); fireEvent.click(screen.getByText('alpha story 4')); fireEvent.click(screen.getByText('alpha story 4')); fireEvent.click(screen.getByText('alpha story 5'))
  expect(screen.getByText('2 selected')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: /^Mark read/ }))
  expect(calls.onMarkRead.mock.calls[0][0].map((one: RssFeedItemBlock) => one.id)).toEqual(['alpha::2', 'alpha::5'])
  expect(calls.onOpen).not.toHaveBeenCalled()
  expect(screen.queryByText('2 selected')).toBeNull()
})

it('a day jumped to is drawn and scrolled to', () => {
  const list = show()
  fireEvent.click(screen.getByRole('button', { name: 'Jump to a date' }))
  fireEvent.click(screen.getByRole('button', { name: /Dec 14 ?10$/ }))
  expect(titles()).toHaveLength(37)
  expect(list.scrollTop).toBe(2900)
})

it('Escape puts the days away and gives the focus back; the days stand in the bar, not over its buttons', () => {
  show()
  const button = screen.getByRole('button', { name: 'Jump to a date' })
  fireEvent.click(button)
  const days = screen.getByRole('group', { name: 'Days' })
  expect(button.closest('.sticky')?.contains(days)).toBe(true)
  fireEvent.keyDown(days.querySelector('button')!, { key: 'Escape' })
  expect(screen.queryByRole('group', { name: 'Days' })).toBeNull()
  expect(document.activeElement).toBe(button)
})

it('Select and the button that ends it hand each other the focus', () => {
  show()
  const press = (name: string) => { const button = screen.getByRole('button', { name }); button.focus(); fireEvent.click(button) }
  document.documentElement.setAttribute('data-keyboard-nav', '')
  press('Select articles')
  expect(document.activeElement?.getAttribute('aria-label')).toBe('Leave selection mode')
  press('Leave selection mode')
  expect(document.activeElement?.getAttribute('aria-label')).toBe('Select articles')
  document.documentElement.removeAttribute('data-keyboard-nav')
})

it('remembers the article at the top, and opens there again, however far down', () => {
  const list = show()
  list.scrollTop = 330
  fireEvent.scroll(list); wait(50)
  expect(JSON.parse(sessionStorage.getItem(ANCHOR)!)).toEqual({ sourceId: '__all__', itemId: 'alpha::4', offset: -30 })
  cleanup()
  sessionStorage.setItem(ANCHOR, JSON.stringify({ sourceId: 'alpha', itemId: 'alpha::30', offset: -30 }))
  const again = show()
  expect(titles()).toHaveLength(38)
  expect(again.scrollTop).toBe(3030)
  fireEvent.click(screen.getByRole('tab', { name: 'For you' }))
  expect(again.scrollTop).toBe(0)
  expect(titles()).toHaveLength(12)
  expect(sessionStorage.getItem(ANCHOR)).toBeNull()
})

it('a pull at the top refreshes once it is far enough', () => {
  const list = show()
  const pull = (by: number) => {
    fireEvent.touchStart(list, { touches: [{ clientY: 100 }] }); fireEvent.touchMove(list, { touches: [{ clientY: 100 + by }] }); fireEvent.touchEnd(list)
  }
  pull(60)
  expect(calls.onRefresh).not.toHaveBeenCalled()
  pull(80)
  expect(calls.onRefresh).toHaveBeenCalledTimes(1)
})
