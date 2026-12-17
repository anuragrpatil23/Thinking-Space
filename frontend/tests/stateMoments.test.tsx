// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { render } from '@testing-library/react'
import { EmptyStateBlock, ErrorStateBlock, LoadingStateBlock } from '@/components/lego_blocks/units/ui/StateBlock'

const Mark = () => <i data-testid="mark" />
// The scene is the only thing here drawn with crisp pixel edges.
const hasScene = (root: HTMLElement) => !!root.querySelector('svg[shape-rendering="crispEdges"]')

describe('the small scenes of a page with nothing to show', () => {
  it('keeps the page\'s own icon, in the thought bubble', () => {
    const { container, getByTestId } = render(<EmptyStateBlock icon={Mark} title="No books yet" />)
    expect(hasScene(container)).toBe(true)
    expect(getByTestId('mark')).toBeTruthy()
  })

  it('stays out of compact states, short lists and errors', () => {
    for (const state of [<EmptyStateBlock compact icon={Mark} title="No match" />, <LoadingStateBlock rows={3} />, <ErrorStateBlock />]) {
      const { container, unmount } = render(state)
      expect(hasScene(container)).toBe(false)
      unmount()
    }
  })

  it('never moves', () => {
    const { container } = render(<><EmptyStateBlock done title="All done" /><LoadingStateBlock /></>)
    expect(container.innerHTML).not.toMatch(/animate-|animation/)
  })
})
