// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const mark = { kind: 'text', quote: 'three words', pre: '', post: '', loc: { start: 0, end: 11 }, color: 'green', del: 0 }
const live = [{ id: 'm', mark }]
const put = vi.fn()
vi.mock('@/services/orchestrators/readingMarksOrch', async load => ({
  ...await load<object>(),
  openReadingMarksOrch: () => ({ subscribe: () => () => {}, getLive: () => live, put, close: () => {} }),
  locateReadingQuoteOrch: (text: string) => { const start = text.indexOf('three words'); return start < 0 ? null : { start, end: start + 11 } },
}))

/** The browser's registry, which jsdom has not. */
class Highlights extends Set<Range> { priority = 0 }
vi.stubGlobal('Highlight', class extends Highlights { constructor(...ranges: Range[]) { super(ranges) } })
vi.stubGlobal('CSS', { highlights: new Map<string, Highlights>() })
const lit = () => [...(CSS.highlights as unknown as Map<string, Highlights>).values()].flatMap(one => [...one]).map(String)

import RouteActivityProviderBlock from '@/components/lego_blocks/units/RouteActivityProviderBlock'
import ReadingTextMarksBlock from '@/components/lego_blocks/integrations/ReadingTextMarksBlock'
import { useNoteFindInViewBlock } from '@/components/lego_blocks/hooks/units/useNoteFindInViewBlock'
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
