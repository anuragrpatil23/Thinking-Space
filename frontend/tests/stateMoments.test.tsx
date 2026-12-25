// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { TableCellBlock } from '@/components/lego_blocks/units/ui/DataTableBlock'
import { TabPageBlock } from '@/components/lego_blocks/units/ui/TabPageBlock'
import { EmptyStateBlock, ErrorStateBlock, LoadingStateBlock, ProgressBarBlock, StateLineBlock } from '@/components/lego_blocks/units/ui/StateBlock'

afterEach(cleanup)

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

describe('waiting, and how it ends', () => {
  it('says what is being done, to the eye and to a screen reader', () => {
    for (const shape of ['rows', 'text', 'pane'] as const) {
      const { getByRole, unmount } = render(<LoadingStateBlock shape={shape} label="Reading the runs" />)
      expect(getByRole('status', { name: 'Reading the runs' }).textContent).toContain('Reading the runs')
      unmount()
    }
    expect(render(<LoadingStateBlock rows={2} label="Reading the notes" />).container.textContent).toBe('Reading the notes')
  })

  it('shows nothing at once, so a quick load does not flash', () => {
    for (const state of [<LoadingStateBlock />, <LoadingStateBlock shape="text" />, <LoadingStateBlock shape="pane" />, <StateLineBlock kind="waiting">Reading…</StateLineBlock>]) {
      const { container, unmount } = render(state)
      expect(container.querySelector('.ltm-waiting-soon, .ltm-waiting-gap')).toBeTruthy()
      unmount()
    }
  })

  it('is one line in four kinds, and only a failure interrupts', () => {
    const { getByRole, getAllByRole } = render(<>
      <StateLineBlock kind="waiting">Reading the folder…</StateLineBlock>
      <StateLineBlock kind="empty">No tags yet.</StateLineBlock>
      <StateLineBlock kind="done">Saved.</StateLineBlock>
      <StateLineBlock kind="failed" action={{ label: 'Try again', onClick: () => {} }}>The folder could not be read.</StateLineBlock>
    </>)
    expect(getAllByRole('status')).toHaveLength(3)
    expect(getByRole('alert').textContent).toContain('could not be read')
    expect(getByRole('button', { name: 'Try again' })).toBeTruthy()
  })

  it('gives a share only when there is one', () => {
    const { getByRole, rerender } = render(<ProgressBarBlock value={null} label="Copying" />)
    expect(getByRole('progressbar').hasAttribute('aria-valuenow')).toBe(false)
    rerender(<ProgressBarBlock value={0.25} label="Copying" detail="3 of 12" />)
    expect(getByRole('progressbar', { name: 'Copying' }).getAttribute('aria-valuenow')).toBe('25')
    expect(getByRole('progressbar').getAttribute('aria-valuetext')).toBe('3 of 12')
    const marks = () => getByRole('progressbar').parentElement!.querySelectorAll('svg').length
    expect(marks()).toBe(0)
    rerender(<ProgressBarBlock value={1} tone="good" label="Copying" detail="All 12" />)
    expect(marks()).toBe(1)
    rerender(<ProgressBarBlock value={0.5} tone="bad" label="Copying" detail="Stopped at 6" />)
    expect(marks()).toBe(1)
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

  it('keeps no empty place for a summary there is none of', () => {
    const { getByText } = render(<TabPageBlock title="Study" lead={<p>chart</p>}><p>table</p></TabPageBlock>)
    expect(getByText('chart').closest('.grid')?.className).not.toContain('grid-cols-[')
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
