// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DataTableBlock, ViewTabsBlock, type DataTableColumnBlock } from '@/kit/UIKit'
import { orderTableRowsBlock, tableSortKeysBlock } from '@/services/lego_blocks/units/dataTableRowsBlock'
import { tableChartDataBlock, type TableChartFieldBlock } from '@/services/lego_blocks/units/tableChartBlock'
import { copiedTableBlock } from '@/services/lego_blocks/units/tableCopyBlock'
import { sumTableValuesBlock, tableColumnReadBlock } from '@/services/lego_blocks/units/tableValuesBlock'
import '@/components/lego_blocks/units/ui/DataTableChartBlock'
import '@/components/lego_blocks/units/ui/ScienceChartDrawnBlock'

// Rows nobody tidied: gaps, words among the figures, a wrong year, and rows that change under the pointer.

vi.mock('@/components/lego_blocks/hooks/useTabLayoutBlock', () => ({ useTabLayoutBlock: () => ({ isPhone: false, isDesktopApp: true }) }))
// jsdom measures every box as zero, and nothing is drawn before the width is known.
Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 900 })
afterEach(() => { cleanup(); localStorage.clear() })

// Made-up plants, nothing of anyone's.
interface Plant { id: string; name: string; bed: string; sown: string; kg: number | null }
const PLANTS: Plant[] = [
  { id: 'a', name: 'Tomato', bed: 'North', sown: '2026-03-02', kg: 4 },
  { id: 'b', name: 'Basil', bed: 'South', sown: '2026-03-20', kg: 1 },
  { id: 'c', name: 'Leek', bed: 'North', sown: '2026-05-01', kg: 3 },
]
const NEW: Plant = { id: 'z', name: 'Kale', bed: 'South', sown: '2026-05-09', kg: 9 }
const COLUMNS: Array<DataTableColumnBlock<Plant>> = [
  { key: 'name', header: 'Plant' }, { key: 'bed', header: 'Bed' }, { key: 'sown', header: 'Sown' }, { key: 'kg', header: 'Harvest', align: 'right' },
]
const table = (rows: Plant[], extra = {}) => <DataTableBlock rows={rows} columns={COLUMNS} rowKey={plant => plant.id} {...extra} />
const cell = (line: number, column: number) => document.querySelector(`tr[data-line="${line}"] > td[data-col="${column}"]`)!
const box = () => screen.getByRole('group', { name: /^Table:/ })
const copied = () => {
  let text = ''
  fireEvent.copy(box(), { clipboardData: { setData: (kind: string, value: string) => { if (kind === 'text/plain') text = value } } })
  return text
}

describe('rows that change while someone is at them', () => {
  it('a menu that is open stays with its row, and goes when the row is gone', () => {
    const onRowClick = vi.fn()
    const { rerender } = render(table(PLANTS, { onRowClick }))
    fireEvent.contextMenu(cell(1, 0))
    rerender(table([NEW, ...PLANTS], { onRowClick }))
    fireEvent.click(screen.getByRole('menuitem', { name: /^Open/ }))
    expect(onRowClick.mock.calls.map(([plant]) => plant.name)).toEqual(['Basil'])
    fireEvent.contextMenu(cell(2, 0))
    rerender(table([NEW, PLANTS[0], PLANTS[2]], { onRowClick }))
    expect(screen.queryByRole('menuitem', { name: /^Open/ })).toBeNull()
  })

  it('the chart of some selected rows follows them', async () => {
    const { rerender } = render(table(PLANTS, { tools: true }))
    fireEvent.pointerDown(cell(0, 3), { button: 0 })
    fireEvent.pointerMove(cell(1, 3))
    fireEvent.pointerUp(cell(1, 3))
    fireEvent.contextMenu(cell(0, 3))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Chart these cells' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Tomato: 4' })).toBeTruthy(), { timeout: 5000 })
    rerender(table([{ ...PLANTS[0], kg: 40 }, ...PLANTS.slice(1)], { tools: true }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Tomato: 40' })).toBeTruthy())
    expect(screen.queryByRole('button', { name: /^Leek/ })).toBeNull()
  })
})

describe('what a cell shows and gives', () => {
  it('says yes and no, sets a comma between figures, and shows no "NaN"', () => {
    const rows = [{ id: '1', name: 'Fern', dry: true, years: [2024, 2025], share: NaN }, { id: '2', name: 'Moss', dry: false, years: [], share: 2 }]
    render(<DataTableBlock rows={rows} rowKey={row => row.id} columns={[{ key: 'name', header: 'Plant' }, { key: 'dry', header: 'Dry' }, { key: 'years', header: 'Years' }, { key: 'share', header: 'Share', formatValue: value => `${value} kg` }]} />)
    expect([0, 1].map(line => [1, 2, 3].map(column => cell(line, column).textContent))).toEqual([['Yes', '2024, 2025', '—'], ['No', '—', '2 kg']])
  })

  it('keeps a figure on one line, and parts the thousands of a count on the bar and on a tab as beside the rows', () => {
    render(table([{ ...PLANTS[0], kg: -4200000 }], { views: { label: 'Which', value: 'all', onChange: () => {}, options: [{ value: 'all', label: 'All', count: 1234567 }, { value: 'few', label: 'Few', count: 0 }] } }))
    expect([0, 3].map(column => cell(0, column).className.includes('whitespace-nowrap'))).toEqual([false, true])
    expect(document.querySelector('[data-count]')!.textContent).toBe('1,234,567')
    render(<ViewTabsBlock ariaLabel="Sheets" value="a" onChange={() => {}} tabs={[{ id: 'a', label: 'One', count: 12345 }]} />)
    expect(screen.getByRole('tab').textContent).toContain('12,345')
  })

  it('one cell alone is copied as its words: no quotes doubled, and not set in', () => {
    expect(copiedTableBlock([['5" pot']]).text).toBe('5" pot')
    expect(copiedTableBlock([['two\nlines']]).text).toBe('"two\nlines"')
    render(table([PLANTS[0]], { childrenOf: (plant: Plant) => (plant.id === 'a' ? [PLANTS[1], PLANTS[2]] : []) }))
    const press = (line: number, extra = {}) => { fireEvent.pointerDown(cell(line, 0), { button: 0, metaKey: true, ...extra }); fireEvent.pointerUp(cell(line, 0)) }
    press(1)
    expect(copied()).toBe('Basil')
    press(2, { metaKey: false, shiftKey: true })
    expect(copied()).toBe('    Basil\n    Leek')
  })
})

describe('columns with gaps and strays', () => {
  it('knows a column of figures that begins far down', () => {
    const rows = Array.from({ length: 900 }, (_, at) => ({ kg: at < 700 ? null : at }))
    expect(tableColumnReadBlock({ key: 'kg', header: 'Harvest' }, rows).kind).toBe('number')
  })

  it('sorts figures by size with a word among them, below zero and with decimals too', () => {
    const rows = [3, 'none yet', -5, 1.25, null, -10, 1.5]
    expect(orderTableRowsBlock(rows, tableSortKeysBlock(rows), 'asc')).toEqual([-10, -5, 1.25, 1.5, 3, 'none yet', null])
    expect(orderTableRowsBlock(rows, tableSortKeysBlock(rows), 'desc')).toEqual(['none yet', 3, 1.5, 1.25, -5, -10, null])
  })

  it('a sum of nothing is 0, not -0', () => {
    expect(Object.is(sumTableValuesBlock([0.3, -0.1, -0.2])!.total, 0)).toBe(true)
  })

  it('one wrong year does not push every other month out of the chart', () => {
    const sown: TableChartFieldBlock<Plant> = { key: 'sown', name: 'Sown', isDate: true, isName: false, of: plant => plant.sown.slice(0, 7), say: value => value }
    const { bars, left } = tableChartDataBlock({ rows: [...PLANTS, { ...NEW, sown: '2206-05-09' }], x: [sown], y: [{ key: 'kg', name: 'Harvest', of: plant => plant.kg, say: String }], split: null, how: 'sum' })
    expect([bars.map(bar => bar.id), left]).toEqual([['2026-03', '2026-04', '2026-05', '2206-05'], 0])
  })

  it('a word among the days is a row without a date: in the chart, and whole in the filter', async () => {
    const rows = [...Array.from({ length: 41 }, (_, at): Plant => ({ ...PLANTS[at % 3], id: `p${at}` })), { ...NEW, sown: 'not dated yet' }]
    render(table(rows, { tools: true }))
    fireEvent.contextMenu(cell(41, 2))
    expect(screen.getByRole('menuitem', { name: 'Filter by not dated yet' })).toBeTruthy()
    fireEvent.click(screen.getByRole('menuitem', { name: 'Chart these cells' }))
    await waitFor(() => expect(screen.getByRole('button', { name: /^\(Blanks\): / })).toBeTruthy(), { timeout: 5000 })
    expect(screen.queryByText(/are left out/)).toBeNull()
  })
})
