// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DataTableBlock, formatTabDayBlock, type DataTableColumnBlock } from '@/kit/UIKit'
import { orderTableRowsBlock, tableSortKeysBlock } from '@/services/lego_blocks/units/dataTableRowsBlock'
import { copiedTableBlock } from '@/services/lego_blocks/units/tableCopyBlock'
import { laidOutColumnsBlock, moveTableColumnBlock, readTableLayoutBlock } from '@/services/lego_blocks/units/tableLayoutBlock'
import { rangeTableRowsBlock } from '@/services/lego_blocks/units/tableFiltersBlock'
import { moveTableSelectionBlock } from '@/services/lego_blocks/units/tableSelectionBlock'
import { sumTableValuesBlock, tableColumnReadBlock, wordsOfNodeBlock } from '@/services/lego_blocks/units/tableValuesBlock'
import { untilDrawnBlock } from './helpers/untilDrawnBlock'

const layoutOf = vi.hoisted(() => ({ isPhone: false }))
vi.mock('@/components/lego_blocks/hooks/useTabLayoutBlock', () => ({ useTabLayoutBlock: () => ({ isPhone: layoutOf.isPhone, isDesktopApp: true }) }))
afterEach(() => { cleanup(); localStorage.clear(); layoutOf.isPhone = false })

// Made-up plants, nothing of anyone's.
interface Plant { id: string; name: string; bed: string; sown: string; kg: number; rank: number }
const PLANTS: Plant[] = [
  { id: 'a', name: 'Tomato', bed: 'North', sown: '2026-03-02', kg: 4.5, rank: 2 },
  { id: 'b', name: 'Basil', bed: 'South', sown: '2026-03-20', kg: 1.5, rank: 0 },
  { id: 'c', name: 'Leek', bed: 'North', sown: '2026-05-01', kg: 3, rank: 1 },
]
let drawn = 0
const COLUMNS: Array<DataTableColumnBlock<Plant>> = [
  { key: 'name', header: 'Plant' },
  { key: 'bed', header: 'Bed', cell: (plant) => { drawn += 1; return <b>{plant.bed}</b> } },
  { key: 'sown', header: 'Sown' },
  { key: 'kg', header: 'Harvest', align: 'right', cell: plant => `${plant.kg} kg` },
  { key: 'state', header: 'State', sortValue: plant => plant.rank, cell: plant => <span>{['Waiting', 'Growing', 'Picked'][plant.rank]}</span> },
]
const table = (extra = {}) => <DataTableBlock rows={PLANTS} columns={COLUMNS} rowKey={plant => plant.id} {...extra} />
const box = () => screen.getByRole('group', { name: /^Table:/ })
const cell = (line: number, column: number) => document.querySelector(`tr[data-line="${line}"] > td[data-col="${column}"]`)!
const names = () => [...document.querySelectorAll('tbody tr[data-line]')].map(row => row.querySelector('td')?.textContent)
const drag = (from: Element, to: Element) => {
  fireEvent.pointerDown(from, { button: 0 })
  fireEvent.pointerMove(to)
  fireEvent.pointerUp(to)
}
const copied = () => {
  const data: Record<string, string> = {}
  fireEvent.copy(box(), { clipboardData: { setData: (kind: string, value: string) => { data[kind] = value } } })
  return data
}

/** What a selection comes to: in the table's tab, or in the bar of a table without one. */
const sums = () => document.querySelector('[data-table-sum], [data-table-bar]')

describe('cells: what a selection copies and adds up', () => {
  it('copies the stored values of a dragged block, and the words of a column that has only a drawing', () => {
    render(table())
    drag(cell(0, 1), cell(1, 4))
    expect(copied()['text/plain']).toBe('North\t2026-03-02\t4.5\tPicked\nSouth\t2026-03-20\t1.5\tWaiting')
    expect(copied()['text/html']).toContain('<td>4.5</td>')
  })

  it('counts, copies and finds only the columns that are shown', async () => {
    render(table({ tools: true }))
    fireEvent.click(screen.getByRole('button', { name: /^Bed: sort/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Hide column' }))
    drag(cell(0, 0), cell(1, 1))
    expect(copied()['text/plain']).toBe('Tomato\t2026-03-02\nBasil\t2026-03-20')
    fireEvent.keyDown(box(), { key: 'a', metaKey: true })
    await waitFor(() => expect(sums()?.textContent).toContain('12 cells'))
    fireEvent.click(screen.getByRole('button', { name: 'Find in the table' }))
    fireEvent.change(screen.getByPlaceholderText('Find in the table'), { target: { value: 'South' } })
    expect(names()).toEqual([])
    fireEvent.change(screen.getByPlaceholderText('Find in the table'), { target: { value: 'Basil' } })
    expect(names()).toEqual(['Basil'])
  })

  it('says how many cells, with a total only for one column of numbers', async () => {
    render(table())
    drag(cell(0, 3), cell(2, 3))
    await waitFor(() => expect(sums()?.textContent).toContain('3 cells'))
    expect(sums()!.textContent).toContain('Total 9')
    expect(sums()!.textContent).toContain('Average 3')
    act(() => { fireEvent.pointerDown(document.body) })
    await waitFor(() => expect(sums()).toBeNull())
  })

  it('selecting, dragging and the arrow keys draw no row again', () => {
    render(table())
    const before = drawn
    drag(cell(0, 1), cell(2, 3))
    fireEvent.keyDown(box(), { key: 'ArrowDown' })
    fireEvent.keyDown(box(), { key: 'a', metaKey: true })
    expect(copied()['text/plain'].split('\n')).toHaveLength(3)
    expect(drawn).toBe(before)
  })

  it('leaves a group\'s own line out of a copy, and steps over it', () => {
    render(table({ groups: [{ id: 'North', label: 'North' }, { id: 'South', label: 'South' }], groupOf: (plant: Plant) => plant.bed }))
    fireEvent.pointerDown(cell(2, 1), { button: 0 })
    fireEvent.keyDown(box(), { key: 'ArrowDown', shiftKey: true })
    expect(copied()['text/plain']).toBe('North\nSouth')
  })
})

describe('cells: what opens a row', () => {
  /** A real click: down, up and the click that follows, with the place it is at. */
  const press = (on: Element, how: Record<string, unknown> = {}) => {
    const at = { button: 0, clientX: 40, clientY: 40, ...how }
    fireEvent.pointerDown(on, at)
    fireEvent.pointerUp(on, at)
    fireEvent.click(on, at)
  }
  const marked = () => [...document.querySelectorAll('[data-table-block]')].some(one => (one as HTMLElement).style.display === 'block')
  const hasBlock = () => box().hasAttribute('data-selecting')

  it('a click on any cell opens it, and selects nothing; Enter opens the row one is on', () => {
    const open = vi.fn()
    render(table({ onRowClick: open }))
    press(cell(0, 1))
    expect(open).toHaveBeenLastCalledWith(PLANTS[0])
    press(cell(1, 0))
    expect(open).toHaveBeenLastCalledWith(PLANTS[1])
    expect(marked() || hasBlock()).toBe(false)
    press(cell(2, 1), { metaKey: true })
    fireEvent.keyDown(box(), { key: 'Enter' })
    expect(open).toHaveBeenLastCalledWith(PLANTS[2])
    expect(open).toHaveBeenCalledTimes(3)
  })

  it('a double-click opens once, and its second click presses nothing that came under the pointer', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      const open = vi.fn()
      const under = vi.fn()
      render(<>{table({ onRowClick: open })}<button type="button" onClick={under}>Delete</button></>)
      press(cell(0, 1), { detail: 1 })
      press(cell(0, 1), { detail: 2 })
      fireEvent.click(screen.getByText('Delete'), { detail: 2, clientX: 41, clientY: 40 })
      expect(open).toHaveBeenCalledTimes(1)
      expect(under).not.toHaveBeenCalled()
      fireEvent.click(screen.getByText('Delete'), { detail: 1, clientX: 300, clientY: 40 })
      expect(under).toHaveBeenCalledTimes(1)
      vi.advanceTimersByTime(600)
      fireEvent.click(screen.getByText('Delete'), { detail: 1, clientX: 40, clientY: 40 })
      expect(under).toHaveBeenCalledTimes(2)
    } finally { vi.useRealTimers() }
  })

  it('a drag selects and opens nothing, a short one within a cell too; so do Cmd-click and Shift-click', () => {
    const open = vi.fn()
    render(table({ onRowClick: open }))
    drag(cell(0, 1), cell(1, 3))
    fireEvent.click(cell(1, 3))
    expect(copied()['text/plain']).toBe('North\t2026-03-02\t4.5\nSouth\t2026-03-20\t1.5')
    fireEvent.pointerDown(cell(2, 1), { button: 0, clientX: 10, clientY: 10 })
    fireEvent.pointerMove(cell(2, 1), { clientX: 20, clientY: 10 })
    fireEvent.pointerUp(cell(2, 1), { clientX: 20, clientY: 10 })
    fireEvent.click(cell(2, 1), { clientX: 20, clientY: 10 })
    expect(copied()['text/plain']).toBe('North')
    press(cell(1, 1), { metaKey: true })
    expect(copied()['text/plain']).toBe('South')
    press(cell(1, 2), { shiftKey: true })
    expect(copied()['text/plain']).toBe('South\t2026-03-20')
    expect(open).not.toHaveBeenCalled()
  })

  it('a click beside a block of cells only lets it go; the next one opens; beside one cell it opens at once', () => {
    const open = vi.fn()
    render(table({ onRowClick: open }))
    drag(cell(0, 1), cell(1, 3))
    press(cell(2, 1))
    expect(open).not.toHaveBeenCalled()
    expect(hasBlock()).toBe(false)
    press(cell(2, 1))
    expect(open).toHaveBeenCalledTimes(1)
    press(cell(0, 1), { metaKey: true })
    press(cell(1, 1))
    expect(open).toHaveBeenCalledTimes(2)
  })

  it('a cell that can be changed is selected; one with a press or a button of its own does that', () => {
    const open = vi.fn()
    const own = vi.fn()
    const water = vi.fn()
    const columns: Array<DataTableColumnBlock<Plant>> = [
      { key: 'name', header: 'Plant' }, { key: 'bed', header: 'Bed', edit: { when: plant => plant.id === 'a' } },
      { key: 'sown', header: 'Sown', onCellClick: () => own }, { key: 'kg', header: 'Harvest', cell: () => <button type="button" onClick={water}>Water</button> },
    ]
    render(table({ columns, onRowClick: open, onEdit: vi.fn() }))
    press(cell(0, 1))
    expect(hasBlock()).toBe(true)
    press(cell(0, 2))
    press(cell(0, 3).querySelector('button')!)
    expect([own.mock.calls.length, water.mock.calls.length, open.mock.calls.length]).toEqual([1, 1, 0])
    press(cell(1, 1))
    expect(open).toHaveBeenLastCalledWith(PLANTS[1])
    expect(screen.getAllByRole('button', { name: 'Tomato' })).toHaveLength(1)
  })

  it('a right-click opens nothing, and leaves no cell selected behind it', () => {
    const open = vi.fn()
    render(table({ onRowClick: open }))
    fireEvent.contextMenu(cell(0, 1))
    expect(hasBlock()).toBe(true)
    // The keyboard is still on the table
    fireEvent.keyDown(box(), { key: 'Enter' })
    fireEvent.keyDown(box(), { key: 'Escape' })
    expect(screen.queryByRole('menuitem')).toBeNull()
    expect(hasBlock()).toBe(false)
    expect(open).not.toHaveBeenCalled()
  })

  it('back from its page, the row is marked and the keys go on from it, with no cell framed', () => {
    const open = vi.fn()
    render(table({ onRowClick: open }))
    press(cell(1, 2))
    cleanup()
    render(table({ onRowClick: open }))
    expect(document.querySelector('tr[aria-selected="true"]')?.getAttribute('data-line')).toBe('1')
    expect(document.activeElement).toBe(box())
    expect(hasBlock()).toBe(false)
    fireEvent.keyDown(box(), { key: 'Enter' })
    expect(open).toHaveBeenLastCalledWith(PLANTS[1])
    fireEvent.keyDown(box(), { key: 'ArrowDown' })
    expect(copied()['text/plain']).toBe('Leek')
    expect(document.querySelector('tr[aria-selected="true"]')).toBeNull()
  })

  it('a table can say which column names the row, and can keep whole rows that are pressed', () => {
    const open = vi.fn()
    render(table({ onRowClick: open, opensFrom: 'bed' }))
    fireEvent.click(within(cell(0, 1) as HTMLElement).getByRole('button', { name: 'North' }))
    expect(open).toHaveBeenCalledTimes(1)
    cleanup()
    render(table({ onRowClick: open, cells: false }))
    fireEvent.click(cell(0, 3))
    expect(open).toHaveBeenCalledTimes(2)
    expect(screen.queryByRole('group', { name: /^Table:/ })).toBeNull()
  })

  it('keeps whole rows on a phone where a table is asked for', () => {
    layoutOf.isPhone = true
    const open = vi.fn()
    render(table({ onRowClick: open, phone: 'table' }))
    fireEvent.click(cell(0, 3))
    expect(open).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('button', { name: /sort, filter/ })).toBeNull()
  })

  it('Space shows every column, a hidden one too', () => {
    render(table())
    fireEvent.click(screen.getByRole('button', { name: /^Sown: sort/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Hide column' }))
    expect(screen.queryByText(formatTabDayBlock('2026-03-02'))).toBeNull()
    fireEvent.pointerDown(cell(0, 1), { button: 0 })
    fireEvent.keyDown(box(), { key: ' ' })
    expect(within(screen.getByRole('dialog', { name: 'Quick look' })).getByText(formatTabDayBlock('2026-03-02'))).toBeTruthy()
  })
})

describe('the layout is remembered', () => {
  const heads = () => [...document.querySelectorAll('th')].map(head => head.textContent)
  it('keeps hidden columns and the sort for the next time, until everything is put back', () => {
    render(table())
    fireEvent.click(screen.getByRole('button', { name: /^Bed: sort/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Hide column' }))
    fireEvent.click(screen.getByRole('button', { name: 'Harvest' }))
    cleanup()
    render(table())
    expect(heads()).toEqual(['Plant', 'Sown', 'Harvest', 'State'])
    expect(names()).toEqual(['Basil', 'Leek', 'Tomato'])
    fireEvent.click(screen.getByRole('button', { name: /^Sown: sort/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Columns…' }))
    fireEvent.click(screen.getByRole('button', { name: 'Put everything back' }))
    expect(heads()).toEqual(['Plant', 'Bed', 'Sown', 'Harvest', 'State'])
    expect(names()).toEqual(['Tomato', 'Basil', 'Leek'])
  })

  it('two tables with a layoutId of their own do not share one', () => {
    render(table({ layoutId: 'one' }))
    fireEvent.click(screen.getByRole('button', { name: 'Harvest' }))
    cleanup()
    render(table({ layoutId: 'two' }))
    expect(names()).toEqual(['Tomato', 'Basil', 'Leek'])
  })
})

describe('long tables', () => {
  const many = Array.from({ length: 20_000 }, (_, at): Plant => ({ ...PLANTS[at % 3], id: `p${at}`, name: `Plant ${at}`, kg: at }))
  it('Find, sort, filter and Cmd+A draw only the rows on screen, whatever the length', async () => {
    render(table({ rows: many, maxHeight: 600 }))
    const most = 400
    const costs = (act: () => void) => { const before = drawn; act(); return drawn - before }
    expect(costs(() => fireEvent.click(screen.getByRole('button', { name: 'Harvest' })))).toBeLessThan(most)
    expect(costs(() => fireEvent.keyDown(box(), { key: 'a', metaKey: true }))).toBe(0)
    expect(costs(() => fireEvent.click(screen.getByRole('button', { name: /^Bed: sort/ })))).toBe(0)
    fireEvent.click(screen.getByRole('button', { name: 'Find in the table' }))
    const field = screen.getByPlaceholderText('Find in the table')
    const before = drawn
    fireEvent.change(field, { target: { value: 'plant 1999' } })
    await untilDrawnBlock(() => expect(document.querySelector('.ltm-table-rows')?.textContent).toBe('11 of 20,000 rows'))
    expect(drawn - before).toBeLessThan(most)
  })

  it('keeps the sort when the page draws it again with the same rows', () => {
    const asked = vi.fn((plant: Plant) => plant.kg)
    const compared = vi.spyOn(Uint32Array.prototype, 'sort')
    const columns = () => [{ key: 'name', header: 'Plant' }, { key: 'kg', header: 'Harvest', sortValue: asked }]
    const { rerender } = render(<DataTableBlock rows={many} columns={columns()} rowKey={plant => plant.id} initialSort={{ key: 'kg', direction: 'desc' }} maxHeight={600} />)
    const sorts = compared.mock.calls.length
    rerender(<DataTableBlock rows={[...many]} columns={columns()} rowKey={plant => plant.id} initialSort={{ key: 'kg', direction: 'desc' }} maxHeight={600} />)
    expect(compared.mock.calls.length).toBe(sorts)
    compared.mockRestore()
  })

  it('has no Find and Columns over a few rows', () => {
    render(table())
    expect(screen.queryByPlaceholderText('Find in the table')).toBeNull()
  })
})

describe('the parts, by themselves', () => {
  it('sorts words as a person does, numbers in words by size, empty last both ways, ties as they came', () => {
    const sorted = (values: unknown[], direction: 'asc' | 'desc') => orderTableRowsBlock(values, tableSortKeysBlock(values), direction)
    expect(sorted(['Row 10', 'row 2', '', 'Äpfel', 'apple'], 'asc')).toEqual(['Äpfel', 'apple', 'row 2', 'Row 10', ''])
    expect(sorted(['b 2', 'B 10', 'a', null], 'desc')).toEqual(['B 10', 'b 2', 'a', null])
    expect(sorted(['x', 'X', 'x'], 'desc')).toEqual(['x', 'X', 'x'])
    expect(sorted([3, NaN, 1, 2], 'asc')).toEqual([1, 2, 3, NaN])
  })

  it('knows what a column holds, and never takes a rank for a figure', () => {
    const read = (key: string) => tableColumnReadBlock(COLUMNS.find(column => column.key === key)!, PLANTS)
    expect([read('name').kind, read('sown').kind, read('kg').kind]).toEqual(['text', 'date', 'number'])
    expect(read('kg').stored!(PLANTS[0])).toBe(4.5)
    expect(read('state').stored).toBeUndefined()
    expect(wordsOfNodeBlock(<span>Needs <b>water</b>{null}{3}</span>)).toBe('Needs water 3')
  })

  it('adds up without the machine\'s stray digits, and leaves the empty ones out of the average', () => {
    expect(sumTableValuesBlock([0.1, 0.2, null])).toEqual({ count: 2, total: 0.3, average: 0.15 })
    expect(sumTableValuesBlock([null, 'x'])).toBeNull()
    // Never longer than the column: one decimal more for an average, in money two.
    expect(sumTableValuesBlock([35, 8, 21, 34, 7, 20], true)).toEqual({ count: 6, total: 125, average: 20.83 })
    expect(sumTableValuesBlock([35, 8, 21, 34, 7, 20])!.average).toBe(20.8)
    expect(sumTableValuesBlock([1.25, 1.5, 2])!.average).toBe(1.583)
    expect(sumTableValuesBlock([1 / 3, 1 / 3])!.total).toBe(0.67)
    expect(sumTableValuesBlock([0.0035, 0.004], true)).toEqual({ count: 2, total: 0.0075, average: 0.0037 })
  })

  it('writes a cell with a tab, a line break or a tag so that a sheet reads it back', () => {
    expect(copiedTableBlock([['a\tb', 'say "x"', '<i>', null]])).toEqual({ text: '"a\tb"\t"say ""x"""\t<i>\t', html: '<table><tr><td>a\tb</td><td>say "x"</td><td>&lt;i&gt;</td><td></td></tr></table>' })
  })

  it('filters numbers by more than and less than', () => {
    expect(rangeTableRowsBlock(PLANTS, () => plant => plant.kg, { kg: { more: 1.5, less: 4.5 } }).map(plant => plant.id)).toEqual(['c'])
  })

  it('sets columns out: the first ones stay, a new column goes where the table has it', () => {
    const columns = ['name', 'a', 'b', 'c'].map(key => ({ key }))
    const keys = (layout: Parameters<typeof laidOutColumnsBlock>[1]) => laidOutColumnsBlock(columns, layout, 1).map(column => column.key)
    expect(keys({ order: ['c', 'a'], hidden: ['name'] })).toEqual(['name', 'c', 'a', 'b'])
    expect(keys({ hidden: ['b'] })).toEqual(['name', 'a', 'c'])
    expect(moveTableColumnBlock(['name', 'a', 'b', 'c'], 'c', 'a')).toEqual(['name', 'c', 'a', 'b'])
    expect(moveTableColumnBlock(['name', 'a', 'b'], 'a', null)).toEqual(['name', 'b', 'a'])
    expect(readTableLayoutBlock({ order: [1], widths: { a: 'x' }, sort: { key: 'a', direction: 'up' } })).toEqual({ order: undefined, hidden: undefined, widths: undefined, sort: undefined })
  })

  it('moves by the arrow keys: Cmd to the end, Shift keeps where it began', () => {
    const at = { line: 1, column: 1, toLine: 1, toColumn: 1 }
    const over = { lines: 5, columns: 3, isRow: (line: number) => line !== 0 }
    expect(moveTableSelectionBlock(at, 'ArrowDown', { ...over, far: true, extend: true })).toEqual({ line: 1, column: 1, toLine: 4, toColumn: 1 })
    expect(moveTableSelectionBlock(at, 'ArrowUp', over)?.toLine).toBe(1)
    expect(moveTableSelectionBlock(null, 'ArrowDown', over)).toEqual({ line: 1, column: 0, toLine: 1, toColumn: 0 })
  })
})

describe('the tab over the card', () => {
  const field = () => screen.queryByPlaceholderText('Find in the table') as HTMLInputElement | null
  const type = (words: string) => fireEvent.change(field()!, { target: { value: words } })

  it('says rows and columns, and the numbers of a selection in the place of the rows', async () => {
    render(table({ tools: true, rowWord: 'plants' }))
    const tab = document.querySelector('.ltm-table-tab')!
    expect(tab.textContent).toBe('3 plants5 columns')
    drag(cell(0, 3), cell(2, 3))
    await waitFor(() => expect(tab.textContent).toBe('3 cells · Total 9 · Average 35 columns'))
    expect(document.querySelector('[data-table-bar]')).toBeNull()
    act(() => { fireEvent.pointerDown(document.body) })
    await waitFor(() => expect(tab.textContent).toBe('3 plants5 columns'))
    // One cell alone is no sum.
    drag(cell(0, 3), cell(0, 3))
    await act(() => new Promise(done => requestAnimationFrame(() => done(undefined))))
    expect(tab.textContent).toBe('3 plants5 columns')
    fireEvent.click(screen.getByRole('button', { name: /^Bed: sort/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Hide column' }))
    expect(screen.getByRole('button', { name: 'Columns' }).textContent).toBe('4 of 5 columns')
  })

  it('opens Find with Cmd+F, keeps it while something is typed, and Esc clears and closes it', () => {
    render(table({ tools: true }))
    expect(field()).toBeNull()
    // The page's own search is left alone: the press is taken.
    expect(fireEvent.keyDown(box(), { key: 'f', metaKey: true })).toBe(false)
    expect(document.activeElement).toBe(field())
    type('Basil')
    fireEvent.blur(field()!)
    expect(field()!.value).toBe('Basil')
    expect(names()).toEqual(['Basil'])
    fireEvent.keyDown(field()!, { key: 'Escape' })
    expect(field()).toBeNull()
    expect(names()).toHaveLength(3)
    fireEvent.click(screen.getByRole('button', { name: 'Find in the table' }))
    fireEvent.blur(field()!)
    expect(field()).toBeNull()
  })

  it('is not there without a tool', () => {
    render(table())
    expect(document.querySelector('.ltm-table-tab')).toBeNull()
  })

  it('a right-click begins with Copy, for one cell with its words, and holds the tab\'s own entries', () => {
    const onMine = vi.fn()
    render(table({ onRowClick: vi.fn(), rowMenu: (plant: Plant, on: Element) => [{ key: 'mine', label: `Water ${on.tagName}`, onClick: () => onMine(plant.id) }] }))
    const offered = () => screen.getAllByRole('menuitem').map(one => one.textContent)
    fireEvent.contextMenu(cell(0, 1).querySelector('b')!)
    expect(offered().slice(0, 3)).toEqual(['Copy “North”⌘C', 'Open↩', 'Water B'])
    fireEvent.click(screen.getByText('Water B'))
    expect(onMine).toHaveBeenCalledWith('a')
    drag(cell(0, 1), cell(1, 3))
    fireEvent.contextMenu(cell(1, 2))
    expect(offered().slice(0, 4)).toEqual(['Copy⌘C', 'Copy with headings', 'Open↩', 'Water TD'])
    expect(screen.getByText('Chart these cells')).toBeTruthy()
  })

  it('on a phone\'s card, and in a table pressed whole, a hold offers the tab\'s own entries', () => {
    layoutOf.isPhone = true
    render(table({ onRowClick: vi.fn(), rowMenu: () => [{ key: 'mine', label: 'Water it', onClick: vi.fn() }] }))
    fireEvent.contextMenu(document.querySelector('tr[data-line="0"]')!)
    expect(screen.getAllByRole('menuitem').map(one => one.textContent)).toEqual(['Open', 'Water it'])
    cleanup()
    layoutOf.isPhone = false
    render(table({ cells: false, rowMenu: () => [{ key: 'mine', label: 'Water it', onClick: vi.fn() }] }))
    fireEvent.contextMenu(cell(1, 1))
    expect(screen.getAllByRole('menuitem').map(one => one.textContent)).toEqual(['Water it'])
  })

  it('a right-click by the control key keeps the block, and the little scroll of a two-finger tap keeps the menu', () => {
    vi.useFakeTimers({ toFake: ['performance'] })
    vi.spyOn(navigator, 'platform', 'get').mockReturnValue('MacIntel')
    try {
      render(table())
      drag(cell(0, 1), cell(1, 3))
      fireEvent.pointerDown(cell(1, 2), { button: 0, ctrlKey: true })
      fireEvent.contextMenu(cell(1, 2), { ctrlKey: true })
      fireEvent.pointerUp(cell(1, 2), { button: 0, ctrlKey: true })
      expect(document.querySelector('[data-table-block]')).toBeTruthy()
      expect([...document.querySelectorAll('tr[data-in]')]).toHaveLength(2)
      fireEvent.scroll(window)
      expect(screen.getByText('Copy with headings')).toBeTruthy()
      vi.advanceTimersByTime(300)
      fireEvent.scroll(window)
      expect(screen.queryByText('Copy with headings')).toBeNull()
    } finally { vi.useRealTimers(); vi.restoreAllMocks() }
  })
})

it('the rectangle stays on the cells through a right-click and Copy, and fills once to show what was taken', async () => {
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(80) // jsdom lays nothing out
  const fills = vi.fn()
  Object.assign(HTMLElement.prototype, { animate: fills })
  const writeText = vi.fn(async () => undefined)
  vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { clipboard: { writeText } }))
  try {
    render(table())
    const seen = () => [...document.querySelectorAll<HTMLElement>('[data-table-block]')].map(mark => mark.style.display)
    drag(cell(0, 0), cell(1, 1))
    expect(seen()).toContain('block')
    fireEvent.contextMenu(cell(0, 1))
    expect(seen()).toContain('block')
    fireEvent.pointerDown(screen.getByRole('menuitem', { name: /^Copy ?⌘C/ }))
    fireEvent.click(screen.getByRole('menuitem', { name: /^Copy ?⌘C/ }))
    await waitFor(() => expect(fills).toHaveBeenCalled())
    expect(writeText).toHaveBeenCalledWith('Tomato\tNorth\nBasil\tSouth')
    expect(seen()).toContain('block')
  } finally {
    delete (HTMLElement.prototype as { animate?: unknown }).animate
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  }
})
