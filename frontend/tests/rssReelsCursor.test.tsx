// @vitest-environment jsdom
// Where the reader is in the reels, and what leaving a card has read.
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import RouteActivityProviderBlock from '@/components/lego_blocks/units/RouteActivityProviderBlock'
import { useRssDeckCursorBlock } from '@/components/lego_blocks/hooks/shared/useRssDeckCursorBlock'
import { rssNextUnreadIndexBlock } from '@/services/lego_blocks/units/rssDeckBlock'
import type { RssUnreadInboxEntryBlock } from '@/services/lego_blocks/units/rssDuplicateBlock'

const HEIGHT = 100
const deck = (ids: string, read = '') => [...ids].map(id => ({ item: { id, read: read.includes(id) }, feedTitle: 'Garden' })) as unknown as RssUnreadInboxEntryBlock[]
const scroller = document.createElement('div')
Object.defineProperty(scroller, 'clientHeight', { value: HEIGHT })
function lay(entries: RssUnreadInboxEntryBlock[]) {
  scroller.replaceChildren(...entries.map((_, index) => {
    const card = document.createElement('section')
    Object.defineProperty(card, 'offsetTop', { value: 40 + index * HEIGHT })
    return card
  }))
}

beforeEach(() => { vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame'] }); scroller.scrollTop = 0 })
afterEach(() => { cleanup(); vi.useRealTimers() })

const frames = () => act(() => { vi.advanceTimersByTime(50) })
let isShown = true
function open(first: RssUnreadInboxEntryBlock[]) {
  isShown = true
  const marked: string[] = []
  lay(first)
  const view = renderHook(({ entries }) => useRssDeckCursorBlock({ entries, onMarkRead: items => marked.push(items.map(item => item.id).join('')) }), {
    initialProps: { entries: first },
    wrapper: ({ children }) => <RouteActivityProviderBlock active={isShown}>{children}</RouteActivityProviderBlock>,
  })
  act(() => view.result.current.attachScroller(scroller))
  frames()
  const swipeTo = (index: number) => {
    scroller.scrollTop = index * HEIGHT
    act(() => { scroller.dispatchEvent(new Event('scroll')) })
    frames()
  }
  return { ...view, marked, swipeTo }
}

it('reads a card when it is left, several in one write, and nothing on the way back', () => {
  const { marked, swipeTo, result } = open(deck('abcde'))
  expect(marked).toEqual([])
  swipeTo(1)
  swipeTo(4)
  swipeTo(2)
  expect(marked).toEqual(['a', 'bcd'])
  expect(result.current.activeIndex).toBe(2)
})

it('reads nothing on a jump, and the next swipe reads again', () => {
  const { marked, swipeTo, result } = open(deck('abcde'))
  act(() => result.current.jumpTo(3))
  expect(scroller.scrollTop).toBe(300)
  frames()
  expect(marked).toEqual([])
  swipeTo(4)
  expect(marked).toEqual(['d'])
})

it('reads the card after a jump to where the reader already was', () => {
  const { marked, swipeTo, result } = open(deck('abc'))
  act(() => result.current.jumpTo(0))
  frames()
  swipeTo(1)
  expect(marked).toEqual(['a'])
})

it('does not take articles that arrive for a swipe', () => {
  const { marked, swipeTo, rerender } = open(deck('abc'))
  swipeTo(1)
  const more = deck('xyabc')
  lay(more)
  scroller.scrollTop = 3 * HEIGHT
  rerender({ entries: more })
  swipeTo(4)
  expect(marked).toEqual(['a', 'b'])
})

it('leaves a kept card unread, and reads the last one when the deck closes', () => {
  const { marked, swipeTo, result, unmount } = open(deck('abc'))
  act(() => result.current.keepUnread('a'))
  swipeTo(2)
  unmount()
  expect(marked).toEqual(['b', 'c'])
})

it('stays on its card under an open article, whatever arrives or moves meanwhile', () => {
  const { marked, swipeTo, rerender, result } = open(deck('abcde'))
  swipeTo(2)
  expect(marked).toEqual(['ab'])
  isShown = false
  rerender({ entries: deck('abcde') })
  const more = deck('xyabcde')
  lay(more)
  rerender({ entries: more })
  swipeTo(6)
  expect(marked).toEqual(['ab'])
  isShown = true
  rerender({ entries: more })
  frames()
  expect(result.current.activeIndex).toBe(4)
  expect(scroller.scrollTop).toBe(4 * HEIGHT)
  swipeTo(5)
  expect(marked).toEqual(['ab', 'c'])
})

it('finds the next unread card ahead, else the first one, else none', () => {
  expect(rssNextUnreadIndexBlock(deck('abcd', 'bc'), 0)).toBe(3)
  expect(rssNextUnreadIndexBlock(deck('abcd', 'bcd'), 2)).toBe(0)
  expect(rssNextUnreadIndexBlock(deck('ab', 'ab'), 0)).toBeNull()
})
