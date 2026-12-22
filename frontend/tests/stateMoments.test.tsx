// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { render } from '@testing-library/react'
import { TableCellBlock } from '@/components/lego_blocks/units/ui/DataTableBlock'
import { TabPageBlock } from '@/components/lego_blocks/units/ui/TabPageBlock'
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

  it('draws no panel of its own inside one that is there', () => {
    const { container } = render(<LoadingStateBlock bare rows={2} />)
    expect(container.firstElementChild?.className).not.toMatch(/bg-card|shadow/)
  })

  it('never moves', () => {
    const { container } = render(<><EmptyStateBlock done title="All done" /><LoadingStateBlock /></>)
    expect(container.innerHTML).not.toMatch(/animate-|animation/)
  })
})

describe('a page that opens on one thing', () => {
  it('sets the summary beside it and everything else under both', () => {
    const { getByText } = render(<TabPageBlock title="Study" lead={<p>chart</p>} aside={<p>figures</p>}><p>table</p></TabPageBlock>)
    const top = getByText('figures').closest('aside')?.parentElement
    expect(top?.contains(getByText('Study'))).toBe(true)
    expect(top?.contains(getByText('chart'))).toBe(true)
    expect(top?.contains(getByText('table'))).toBe(false)
  })
})

describe('a cell of two lines', () => {
  it('does not say the same thing twice', () => {
    expect(render(<TableCellBlock primary="Nov 7" secondary="Nov 7" />).container.textContent).toBe('Nov 7')
    expect(render(<TableCellBlock primary="Dec 5" secondary="13 days ago" />).container.textContent).toBe('Dec 513 days ago')
  })
})

describe('a native dropdown', () => {
  it('is drawn in one place', () => {
    const files = import.meta.glob('../src/**/*.tsx', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
    const own = Object.entries(files).filter(([, text]) => [...text.matchAll(/<select\b[\s\S]*?className=("[^"]*")/g)].some(([, classes]) => /appearance-|bg-\[url/.test(classes))).map(([path]) => path)
    expect(own).toEqual([])
  })
})
