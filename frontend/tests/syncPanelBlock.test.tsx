// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { SyncPanelBlock, type SyncRowBlock } from '@/components/lego_blocks/units/ui/SyncPanelBlock'

// The sync sheet F9 used to draw itself, now in the kit for any tab that fetches on its own.
const ROWS: SyncRowBlock[] = [
  {
    id: 'prices', label: 'Prices', status: '5:12 PM', busy: false, spinning: false,
    marks: [{ key: 'AAPL', title: 'AAPL', state: 'fresh' }, { key: 'MSFT', title: 'MSFT', state: 'failed' }],
    failures: [{ key: 'MSFT', label: 'MSFT', error: 'Too many requests' }],
    run: { label: 'Fetch Prices now', title: 'Fetch prices now', disabled: false, onClick: vi.fn() },
  },
  { id: 'filings', label: 'Filings', status: 'Fetching AAPL', busy: true, spinning: true, share: { fresh: 3, failed: 1, total: 10 } },
]

const panel = (extra: Partial<Parameters<typeof SyncPanelBlock>[0]> = {}) => render(
  <SyncPanelBlock
    anchor={document.body}
    onClose={() => undefined}
    tone="bad"
    headline="1 didn't update"
    sub="Last synced 5:12 PM"
    progress={null}
    rows={ROWS}
    recent={{ heading: 'Last came in', empty: 'Nothing yet', groups: [{ key: 'AAPL', label: 'AAPL', at: '2026-12-18T09:00:00Z', lines: [{ key: 'prices', label: 'Prices', text: 'Saved' }] }] }}
    {...extra}
  />,
)

describe('sync panel', () => {
  afterEach(cleanup)

  it('shows each kind of data, a mark per thing or a bar, and what came in', () => {
    panel()
    expect(screen.getByText("1 didn't update")).toBeTruthy()
    expect(screen.getByRole('img', { name: '1 of 2 up to date' })).toBeTruthy()
    expect(screen.getByRole('img', { name: '3 of 10 up to date' })).toBeTruthy()
    expect(screen.getByText('Fetching AAPL')).toBeTruthy()
    expect(screen.getByText('Saved')).toBeTruthy()
  })

  it('folds failures under a count, and runs one kind of data on its button', () => {
    panel()
    expect(screen.queryByText('Too many requests')).toBeNull()
    fireEvent.click(screen.getByText('1 failed'))
    expect(screen.getByText('Too many requests')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Fetch Prices now' }))
    expect(ROWS[0].run!.onClick).toHaveBeenCalledOnce()
  })

  it('names what a source has nothing for in one line, to be asked for again; the raw answer is on hover', () => {
    const again = vi.fn()
    panel({ rows: [{ ...ROWS[0], failures: [{ key: 'MSFT', label: 'MSFT', error: 'The site answered: an error', raw: '{"status":500}' }],
      nothing: { text: 'Not at the site: ACME', title: 'Only stocks traded in the US', again: { label: 'Try again', title: 'Ask again', disabled: false, onClick: again } } }] })
    expect(screen.getByText(/Not at the site: ACME/).title).toBe('Only stocks traded in the US')
    fireEvent.click(screen.getByText('Try again'))
    expect(again).toHaveBeenCalledOnce()
    fireEvent.click(screen.getByText('1 failed'))
    expect(screen.getByText('The site answered: an error').title).toBe('{"status":500}')
  })

  it('offers Stop only while a run goes, and lets children replace the rows', () => {
    const stop = vi.fn()
    panel({ progress: 0.5, stop: { title: 'Stop', onClick: stop }, children: <p>Account details</p> })
    fireEvent.click(screen.getByText('Stop'))
    expect(stop).toHaveBeenCalledOnce()
    expect(screen.getByText('Account details')).toBeTruthy()
    expect(screen.queryByText('Prices')).toBeNull()
  })
})
