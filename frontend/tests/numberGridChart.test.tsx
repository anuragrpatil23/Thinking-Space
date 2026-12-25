// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { NumberGridBlock, type NumberGridColumnBlock, type NumberGridRowBlock } from '@/kit/UIKit'
import { numberGridChangeBlock, numberGridComparedBlock, numberGridEndedBlock, numberGridPlacesBlock, numberGridSectionsBlock, whyNotNumberGridChartBlock } from '@/services/lego_blocks/units/numberGridChartBlock'

beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 900 })
  window.matchMedia ??= vi.fn().mockReturnValue({ matches: true, addEventListener: () => {}, removeEventListener: () => {} })
  window.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} }
})
afterEach(() => { cleanup(); localStorage.clear() })

const say = (value: number) => `$${value}B`
const columns: NumberGridColumnBlock[] = [
  { key: '2027', label: <b>2027</b>, name: '2027', part: '3 months' }, { key: '2026', label: '2026', name: '2026' }, { key: '2025', label: '2025', name: '2025' }, { key: '2024', label: '2024', name: '2024' },
]
const rows: NumberGridRowBlock[] = [
  { key: 'by', kind: 'heading', label: 'By business', isParts: true },
  { key: 'lamps', label: 'Lamps', cells: [{ amount: 3, value: <i>$3B</i> }, 12, 10, 8] },
  { key: 'tools', label: 'Tools', cells: [null, null, 2, 2] },
  { key: 'profit', kind: 'heading', label: 'Profit' },
  { key: 'net', label: 'Net', cells: [1, 4, -1, 2] },
  { key: 'said', label: 'Expected', kind: 'under', cells: [1, 1, 1, 1] },
  { key: 'empty', kind: 'heading', label: 'Nothing here' },
  { key: 'none', label: 'None', cells: ['a', null, null, null] },
]
const places = numberGridPlacesBlock(columns, true)
const [business, profit, ...others] = numberGridSectionsBlock(columns, rows, true)

describe('a grid of figures read as a chart', () => {
  it('has a section for each heading, from old to new, without what has no amounts', () => {
    expect(others).toEqual([])
    expect(places.map(place => place.name)).toEqual(['2024', '2025', '2026', '2027'])
    expect(business.rows.map(row => row.values)).toEqual([[8, 10, 12, 3], [2, 2, null, null]])
    expect(profit.rows.map(row => row.name)).toEqual(['Net'])
  })
  it('compares whole columns only, and the one a column names', () => {
    expect(numberGridComparedBlock(places)).toEqual({ now: 2, then: 1 })
    expect(numberGridComparedBlock(places.map(place => (place.key === '2026' ? { ...place, before: '2024' } : place)))).toEqual({ now: 2, then: 0 })
    expect(numberGridComparedBlock(places.slice(2))).toBeNull()
  })
  it('says why a kind makes no sense', () => {
    expect(whyNotNumberGridChartBlock('stack', business, places)).toBeNull()
    expect(whyNotNumberGridChartBlock('stack', profit, places)).toContain('not the parts')
    expect(whyNotNumberGridChartBlock('stack', { ...profit, isParts: true }, places)).toContain('below zero')
    expect(whyNotNumberGridChartBlock('compare', business, places.slice(2))).toContain('two whole')
  })
  it('knows where a row ends, which an unfinished column is not', () => {
    expect(numberGridEndedBlock(business.rows[1], places)).toBe('2025')
    expect(numberGridEndedBlock({ key: 'a', name: 'A', values: [1, 1, 1, null] }, places)).toBeNull()
  })
  it('writes a change', () => {
    expect(numberGridChangeBlock(10, 12, say)).toBe('+20% from $10B')
    expect(numberGridChangeBlock(10, 8, say, true)).toBe('−20%')
    expect(numberGridChangeBlock(0.004, 0.06, say)).toBe('from $0.004B')
    expect(numberGridChangeBlock(-1, 4, say)).toBe('from $-1B')
    expect(numberGridChangeBlock(null, 4, say)).toBe('new')
    expect(numberGridChangeBlock(4, null, say)).toBe('was $4B')
    expect(numberGridChangeBlock(0, 0, say)).toBe('the same')
  })
})

describe('NumberGridBlock with a chart', () => {
  const show = () => render(<NumberGridBlock columns={columns} rows={rows} chart={{ id: 'made-up', format: say, isNewestFirst: true, choices: <button type="button">Years</button> }} />)
  const pressed = (name: string) => screen.getByRole('button', { name }).getAttribute('aria-pressed')

  it('opens as the table, and a press on a kind draws it; that kind is kept for this table', async () => {
    const { container, unmount } = show()
    expect(screen.getByRole('table')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Years' })).toBeTruthy()
    expect(pressed('Table')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: 'Comparison' }))
    await vi.waitFor(() => expect(container.querySelector('.ltm-science svg')).toBeTruthy(), { timeout: 10_000 })
    expect(screen.queryByRole('table')).toBeNull()
    expect(container.textContent).toContain('Bar: 2026. Upright mark: 2025.')
    unmount()
    show()
    expect(pressed('Table')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: 'Chart' }))
    expect(pressed('Comparison')).toBe('true')
  })

  it('changes its section from the title, where stacked is faint and says why', async () => {
    const { container } = show()
    fireEvent.click(screen.getByRole('button', { name: 'Lines' }))
    await vi.waitFor(() => expect(container.querySelector('.ltm-science svg')).toBeTruthy(), { timeout: 10_000 })
    expect(container.textContent).toContain('Rings: 2027 so far, 3 months')
    expect(container.textContent).toContain('Tools ends in 2025')
    fireEvent.click(screen.getByRole('button', { name: 'By business' }))
    fireEvent.click(screen.getByRole('menuitem', { name: /Profit/ }))
    const stacked = screen.getByRole('button', { name: /^Stacked: / })
    fireEvent.click(stacked)
    expect(stacked.getAttribute('aria-pressed')).toBe('false')
    expect(screen.getByRole('button', { name: 'Profit' })).toBeTruthy()
  })

  it('is the grid alone without one', () => {
    render(<NumberGridBlock columns={columns} rows={rows} />)
    expect(screen.queryByRole('button', { name: 'Lines' })).toBeNull()
  })
})
