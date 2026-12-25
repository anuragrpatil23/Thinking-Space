// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const mark = { kind: 'text', quote: 'three words', pre: '', post: '', loc: { start: 0, end: 11 }, color: 'green', del: 0 }
const live = [{ id: 'm', mark }]
const put = vi.fn()
vi.mock('@/services/orchestrators/readingMarksOrch', async load => ({
  ...await load<object>(),
  openReadingMarksOrch: () => ({ subscribe: () => () => {}, getLive: () => live, put, close: () => {} }),
  locateReadingQuoteOrch: (text: string, { quote }: { quote: string }) => { const start = text.indexOf(quote); return start < 0 ? null : { start, end: start + quote.length } },
}))

/** The browser's registry, which jsdom has not. */
class Highlights extends Set<Range> { priority = 0 }
vi.stubGlobal('Highlight', class extends Highlights { constructor(...ranges: Range[]) { super(ranges) } })
vi.stubGlobal('CSS', { highlights: new Map<string, Highlights>() })
const lit = () => [...(CSS.highlights as unknown as Map<string, Highlights>).values()].flatMap(one => [...one]).map(String)

import RouteActivityProviderBlock from '@/components/lego_blocks/units/RouteActivityProviderBlock'
import ReadingTextMarksBlock from '@/components/lego_blocks/integrations/ReadingTextMarksBlock'
import { useNoteFindInViewBlock } from '@/components/lego_blocks/hooks/units/useNoteFindInViewBlock'
import { requestReadingJumpBlock, takeReadingJumpBlock } from '@/services/lego_blocks/units/readingJumpBlock'
import { literalFindQueryBlock } from '@/services/lego_blocks/units/searchHighlightTermsBlock'
import { useRef } from 'react'
import { MemoryRouter } from 'react-router-dom'

function MarkedNote() {
  const ref = useRef<HTMLDivElement>(null)
  return <><div ref={ref}><p>three words marked</p></div><ReadingTextMarksBlock containerRef={ref} source={{ id: 's', kind: 'markdown', path: 'a.md', title: 'a' } as never} contentKey="1" /></>
}
const query = literalFindQueryBlock('marked')
function SearchedNote() {
  const { ref } = useNoteFindInViewBlock(true, query)
  return <div ref={ref}><p>three words marked</p></div>
}
const frames = () => act(async () => { for (let i = 0; i < 3; i++) await new Promise(done => requestAnimationFrame(done)) })

beforeEach(() => { Element.prototype.scrollIntoView = () => undefined })
afterEach(cleanup)

it.each([['marks', MarkedNote, 'three words'], ['found words', SearchedNote, 'marked']])('the %s of a note behind another tab are not registered', async (_, Note, words) => {
  const tab = (active: boolean) => <MemoryRouter><RouteActivityProviderBlock active={active}><Note /></RouteActivityProviderBlock></MemoryRouter>
  const { rerender, container, unmount } = render(tab(true))
  await frames()
  expect(lit()).toContain(words)

  rerender(tab(false))
  expect(lit()).toEqual([])
  // Its text is laid out again while nobody sees it.
  act(() => { container.querySelector('p')!.textContent = 'and three words marked' })
  await frames()
  expect(lit()).toEqual([])

  rerender(tab(true))
  expect(lit()).toContain(words)
  unmount()
  expect(lit()).toEqual([])
  expect(put).not.toHaveBeenCalled()
})

it('a note asked for at some words comes up there, once', async () => {
  const shown: (string | null)[] = []
  Element.prototype.scrollIntoView = function (this: Element) { shown.push(this.textContent) }
  function List() {
    const ref = useRef<HTMLDivElement>(null)
    return <><div ref={ref}><ul><li>Dunes</li><li><strong>Tides — <em>Mina</em> Castellane.</strong> A friend.</li></ul></div><ReadingTextMarksBlock containerRef={ref} source={{ id: 's', kind: 'markdown', path: 'list.md' } as never} contentKey="1" /></>
  }
  requestReadingJumpBlock({ path: 'list.md', quote: 'Tides — Mina Castellane.' })
  const { container } = render(<MemoryRouter><List /></MemoryRouter>)
  await frames()
  expect(shown).toEqual(['Tides — Mina Castellane.'])
  act(() => { container.querySelector('li')!.textContent = 'Dunes again' })
  await frames()
  expect(shown).toHaveLength(1)
  // Words that are not there are waited for, not used up: the text may still be coming.
  requestReadingJumpBlock({ path: 'list.md', quote: 'Owls' })
  act(() => { container.querySelector('li')!.textContent = 'Dunes' })
  await frames()
  expect(shown).toHaveLength(1)
  expect(takeReadingJumpBlock('list.md')?.quote).toBe('Owls')
})
