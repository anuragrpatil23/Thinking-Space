// @vitest-environment jsdom
// What is said while the page in front has no place for it (a new note, an open note, the graph) was seen by nobody.
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import RouteActivityProviderBlock from '@/components/lego_blocks/units/RouteActivityProviderBlock'
import { AppNoticeHostBlock, TabNoticeHostBlock } from '@/components/lego_blocks/units/ui/TabNoticeHostBlock'
import { dismissTabNoticeBlock, getTabNoticesBlock, showTabNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'

/** A tab that stays loaded, with a place of its own for notices, and a new note, which has none. */
const app = (front: 'tab' | 'note') => (
  <>
    <RouteActivityProviderBlock active={front === 'tab'}><TabNoticeHostBlock /></RouteActivityProviderBlock>
    <div contentEditable data-testid="note" suppressContentEditableWarning><p>Milk</p></div>
    <AppNoticeHostBlock />
  </>
)
const places = () => document.querySelectorAll('[aria-live="polite"]')
const say = (text: string, onShown?: () => void) => act(() => { showTabNoticeBlock({ text, onShown }) })

beforeEach(() => { vi.stubGlobal('innerHeight', 800) })
afterEach(() => {
  act(() => { for (const { id } of getTabNoticesBlock()) dismissTabNoticeBlock(id) })
  cleanup(); vi.unstubAllGlobals(); vi.useRealTimers()
})

it('is drawn on every page, once, by the page itself where it does that', () => {
  const { rerender } = render(app('note'))
  say('Moved to Notes')
  expect(screen.getAllByText('Moved to Notes')).toHaveLength(1)
  rerender(app('tab'))
  expect(places()).toHaveLength(1)
  expect(screen.getAllByText('Moved to Notes')).toHaveLength(1)
  rerender(app('note'))
  expect(places()).toHaveLength(1)
  expect(screen.getAllByText('Moved to Notes')).toHaveLength(1)
})

it('goes by itself on a page that draws none, and says when it was on the screen', () => {
  vi.useFakeTimers()
  render(app('note'))
  const shown = vi.fn()
  say('Your folder is now “My notes”.', shown)
  expect(shown).toHaveBeenCalledTimes(1)
  act(() => { vi.advanceTimersByTime(4000) })
  expect(screen.queryByText(/My notes/)).toBeNull()
})

it('stands at the foot, and under the bars while the line being typed is there', () => {
  render(app('note'))
  const note = screen.getByTestId('note'), line = note.querySelector('p')!
  Object.defineProperty(note, 'isContentEditable', { value: true })
  note.tabIndex = 0
  note.focus()
  document.getSelection()!.setPosition(line.firstChild, 2)
  let bottom = 200
  line.getBoundingClientRect = () => ({ bottom }) as DOMRect
  say('Saved')
  expect(places()[0].className).toContain('bottom-[')
  bottom = 760 // the typing has come down to it
  act(() => { document.dispatchEvent(new Event('selectionchange')) })
  expect(places()[0].className).not.toContain('bottom-[')
  bottom = 200 // it does not jump back
  act(() => { document.dispatchEvent(new Event('selectionchange')) })
  expect(places()[0].className).not.toContain('bottom-[')
})
