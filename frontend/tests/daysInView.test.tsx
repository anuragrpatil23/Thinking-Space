// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { DayInViewTitleBlock, DayPartBlock, useDaysInViewBlock, type DaysInViewBlock } from '@/kit/UIKit'
import { nearestDayBlock } from '@/components/lego_blocks/hooks/shared/useDaysInViewBlock'

const DAYS = ['2026-12-18', '2026-12-17', '2026-12-14']
let crossed: () => void
let scrolled = 0
let watched: string[] = []
beforeEach(() => {
  scrolled = 0
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  vi.stubGlobal('IntersectionObserver', class {
    constructor(callback: () => void) { crossed = callback; watched = [] }
    observe(element: HTMLElement) { watched.push(element.dataset.dayPart!) }
    disconnect() {}
  })
  // Each day is 500 high, in a window of 600.
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    const at = DAYS.indexOf(this.dataset.dayPart ?? '')
    return { top: at < 0 ? 0 : at * 500 - scrolled } as DOMRect
  })
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(600)
  vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(1500)
  vi.spyOn(HTMLElement.prototype, 'scrollTop', 'get').mockImplementation(() => scrolled)
  HTMLElement.prototype.scrollIntoView = function () { scrolled = Math.min(900, DAYS.indexOf(this.dataset.dayPart!) * 500) }
})
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

let inView: DaysInViewBlock
const drawn = vi.fn()
function Page({ days = DAYS }: { days?: string[] }) {
  drawn()
  inView = useDaysInViewBlock(days, days.length === DAYS.length)
  return <div ref={inView.ref} style={{ overflowY: 'auto' }}><h1><DayInViewTitleBlock title="Notes" inView={inView} days={DAYS} onGo={inView.goTo} /></h1>{days.map(day => <DayPartBlock key={day} day={day}>x</DayPartBlock>)}</div>
}
const title = () => screen.getByRole('heading', { level: 1 }).textContent
const scroll = (to: number) => act(() => { scrolled = to; crossed() })

it('says the day at the top as one scrolls, and draws only the title again', () => {
  render(<Page />)
  expect(watched).toEqual(DAYS)
  expect(title()).toBe('NotesforDec18')
  drawn.mockClear()
  scroll(520)
  expect(title()).toBe('NotesforDec17')
  scroll(100)
  expect(title()).toBe('NotesforDec18')
  expect(drawn).not.toHaveBeenCalled()
})

it('says the day one went to, also where the end of the list keeps it from the top', () => {
  render(<Page />)
  act(() => inView.goTo('2026-12-14'))
  act(() => crossed())
  expect([scrolled, title()]).toEqual([900, 'NotesforDec14'])
  scroll(700)
  expect(title()).toBe('NotesforDec17')
})

it('goes to a day once it is drawn', () => {
  const { rerender } = render(<Page days={DAYS.slice(0, 1)} />)
  act(() => inView.goTo('2026-12-17'))
  expect(scrolled).toBe(0)
  rerender(<Page />)
  expect([scrolled, title()]).toEqual([500, 'NotesforDec17'])
})

it('goes to the oldest day there is when the one asked for turns out to have nothing, and follows the scrolling again', () => {
  const { rerender } = render(<Page days={DAYS.slice(0, 2)} />)
  act(() => inView.goTo('2026-12-10'))
  expect(title()).toBe('NotesforDec18')
  rerender(<Page />)
  expect(title()).toBe('NotesforDec14')
  scroll(100)
  expect(title()).toBe('NotesforDec18')
})

it('leads from a day with nothing to the nearest older one, and never back to where one is', () => {
  expect(nearestDayBlock(DAYS, '2026-12-16', '2026-12-17')).toBe('2026-12-14')
  expect(nearestDayBlock(DAYS, '2026-12-15', '2026-12-14')).toBe('2026-12-17')
  expect(nearestDayBlock(DAYS, '2026-12-16', '2026-12-14')).toBe('2026-12-17')
  expect(nearestDayBlock(DAYS, '2026-12-01', '2026-12-17')).toBe('2026-12-14')
  expect(nearestDayBlock(DAYS, '2026-12-30', null)).toBe('2026-12-18')
  expect(nearestDayBlock([], '2026-12-30', null)).toBeNull()
})
