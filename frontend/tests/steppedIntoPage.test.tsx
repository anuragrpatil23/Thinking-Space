// @vitest-environment jsdom
import { useRef } from 'react'
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { SteppedIntoContext } from '@/components/lego_blocks/hooks/units/usePageBarHeadingBlock'
import { useNameSaidBelowBlock } from '@/components/lego_blocks/hooks/shared/useNameSaidBelowBlock'
import MarkdownDocumentNameBlock from '@/components/lego_blocks/integrations/MarkdownDocumentNameBlock'
import type { MarkdownDocumentHeaderProps } from '@/components/lego_blocks/integrations/MarkdownDocumentHeaderBlock'
import { HeadingBlock, PageBarBlock } from '@/kit/UIKit'

vi.mock('@/components/lego_blocks/hooks/useTabLayoutBlock', () => ({ useTabLayoutBlock: () => ({ isPhone: true }) }))

let pass: (isGone: boolean) => void
beforeEach(() => {
  vi.stubGlobal('IntersectionObserver', class {
    private seen: Element[] = []
    constructor(says: (entries: object[]) => void) {
      pass = isGone => act(() => says(this.seen.map(target => ({ target, isIntersecting: !isGone, rootBounds: { top: 44 }, boundingClientRect: { width: 100, height: 20, bottom: isGone ? 10 : 300 } }))))
    }
    observe(element: Element) { this.seen.push(element) }
    unobserve() {}
    disconnect() { this.seen = [] }
  })
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

const page = (isSteppedInto: boolean) => (
  <SteppedIntoContext.Provider value={isSteppedInto}>
    <div style={{ overflowY: 'auto' }}><PageBarBlock title="Review"><HeadingBlock level="page">Review</HeadingBlock></PageBarBlock></div>
  </SteppedIntoContext.Provider>
)
const heading = () => screen.getByRole('heading', { name: 'Review' })

it('a page stepped into has its small title from the start, and the large one for a screen reader alone', () => {
  const { rerender } = render(page(false))
  expect(screen.queryByTitle('To the top')).toBeNull()
  expect(heading().hasAttribute('data-title-in-bar')).toBe(false)
  rerender(page(true))
  expect(screen.getByTitle('To the top').textContent).toBe('Review')
  expect(heading().hasAttribute('data-title-in-bar')).toBe(true)
})

function Note({ name, title }: { name: string; title: string }) {
  const header = useRef<HTMLDivElement>(null)
  const isSaid = useNameSaidBelowBlock(header, name, true)
  return (
    <div style={{ overflowY: 'auto' }}>
      <div ref={header} data-testid="name">{isSaid ? '' : name}</div>
      <div className="prose"><h1>{title}</h1></div>
    </div>
  )
}

it('a note says its name once: in its own heading, and in the header when that has gone', () => {
  render(<Note name="Garden plan" title="Garden  Plan" />)
  expect(screen.getByTestId('name').textContent).toBe('')
  pass(true)
  expect(screen.getByTestId('name').textContent).toBe('Garden plan')
})

it('a heading that says something else leaves the name where it is', () => {
  render(<Note name="Garden plan" title="What to sow" />)
  expect(screen.getByTestId('name').textContent).toBe('Garden plan')
})

it('the header keeps the room of its name while the note says it, so nothing under it moves', () => {
  const props = { breadcrumb: 'Areas', filename: 'Garden plan.md', isIosPhone: true } as MarkdownDocumentHeaderProps
  const { container } = render(
    <div style={{ overflowY: 'auto' }}>
      <MarkdownDocumentNameBlock {...props} />
      <div className="prose"><h1>{'Garden plan.md'}</h1></div>
    </div>,
  )
  expect(container.querySelector('[data-name-room]')).toBeTruthy()
  pass(true)
  expect(container.querySelector('[data-name-room]')).toBeNull()
})
