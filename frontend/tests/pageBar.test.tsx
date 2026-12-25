// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { headingWordsBlock } from '@/components/lego_blocks/hooks/units/usePageBarHeadingBlock'
import { HeadingBlock, PageBarBlock, PageBarRowBlock, TabSectionBlock } from '@/kit/UIKit'

// The browser's own watcher, told by hand which headings have gone up under the bar.
let tell: (words: string, isGone: boolean) => void
let watched: Set<Element>
beforeEach(() => {
  watched = new Set()
  vi.stubGlobal('IntersectionObserver', class {
    constructor(says: (entries: object[]) => void) {
      tell = (words, isGone) => act(() => says([...watched].filter(one => one.textContent === words).map(target => (
        { target, isIntersecting: !isGone, rootBounds: { top: 44 }, boundingClientRect: { width: 100, height: 20, bottom: isGone ? 10 : 300 } }))))
    }
    observe(element: Element) { watched.add(element) }
    unobserve(element: Element) { watched.delete(element) }
    disconnect() { watched.clear() }
  })
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

const page = (withSecond = true) => (
  <div data-testid="scroller" style={{ overflowY: 'auto' }}>
    <PageBarBlock title="Plants">
      <HeadingBlock level="page">Plants</HeadingBlock>
      <TabSectionBlock title="Kitchen">basil</TabSectionBlock>
      {withSecond && <TabSectionBlock title="Hall">fern</TabSectionBlock>}
      <div style={{ overflowY: 'auto' }}><HeadingBlock level="section">In a list of its own</HeadingBlock></div>
    </PageBarBlock>
  </div>
)
const bar = () => { const title = screen.queryByTitle('To the top'); return { shown: Boolean(title?.parentElement?.hasAttribute('data-shown')), words: title?.textContent } }

it('comes once the large title has left, names the section one is in, and gives the name before it back', () => {
  render(page())
  expect(bar()).toEqual({ shown: false, words: undefined })
  tell('Plants', true)
  expect(bar()).toEqual({ shown: true, words: 'Plants' })
  tell('Kitchen', true)
  tell('Hall', true)
  expect(bar().words).toBe('Hall')
  tell('Hall', false)
  expect(bar().words).toBe('Kitchen')
  tell('Kitchen', false)
  tell('Plants', false)
  expect(bar()).toEqual({ shown: false, words: 'Plants' })
})

it('forgets a section that is gone from the page, and leaves a list that scrolls by itself alone', () => {
  const { rerender } = render(page())
  tell('Plants', true); tell('Kitchen', true); tell('Hall', true)
  rerender(page(false))
  expect(bar().words).toBe('Kitchen')
  expect([...watched].map(one => one.textContent)).not.toContain('In a list of its own')
})

it('goes to the top on a click', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: () => undefined, removeEventListener: () => undefined }))
  render(page())
  const scrollTo = vi.fn()
  screen.getByTestId('scroller').scrollTo = scrollTo
  tell('Plants', true)
  fireEvent.click(screen.getByTitle('To the top'))
  expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'auto' })
})

it('keeps one row under the small title, there only once the bar has come', () => {
  render(<div style={{ overflowY: 'auto' }}><PageBarBlock title="Plants"><HeadingBlock level="page">Plants</HeadingBlock><PageBarRowBlock><button>Kitchen only</button></PageBarRowBlock></PageBarBlock></div>)
  expect(screen.queryByText('Kitchen only')).toBeNull()
  tell('Plants', true)
  expect(screen.getByTitle('To the top').parentElement!.contains(screen.getByText('Kitchen only'))).toBe(true)
})

it("takes a heading's own words, without the note beside them", () => {
  const words = (html: string) => { const heading = document.createElement('h2'); heading.innerHTML = html; return headingWordsBlock(heading) }
  expect(words('This week<span class="ml-2">12h 5m</span>')).toBe('This week')
  expect(words('<i></i><span>Kitchen</span><span>3</span>')).toBe('Kitchen')
  const split = document.createElement('h2')
  split.append('3', ' plants', document.createElement('b'))
  expect(headingWordsBlock(split)).toBe('3 plants')
})

it('stands in a box that holds the whole page, so a page one window tall does not take it away', () => {
  render(page())
  const box = document.querySelector('.ltm-page-bar-holder')!.parentElement!
  expect(box).not.toBe(screen.getByTestId('scroller'))
  expect(box.contains(screen.getByText('Hall'))).toBe(true)
})

it('lies under a page opened over it, whose own bar has the way back', () => {
  const layer = (file: string, says: RegExp) => Number(says.exec(readFileSync(file, 'utf8'))![1])
  expect(layer('src/components/lego_blocks/units/ui/WorkspacePaneFillBlock.tsx', /absolute inset-0 z-\[(\d+)\]/)).toBeGreaterThan(layer('src/themes/page-bar.css', /\.ltm-page-bar-holder \{[^}]*z-index: (\d+)/))
})
