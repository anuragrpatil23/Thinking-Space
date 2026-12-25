// @vitest-environment jsdom
import { StrictMode, useState } from 'react'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DataTableBlock, formatTabDayBlock, type DataTableColumnBlock, type DataTableEditBlock } from '@/kit/UIKit'
import { pastedCellsBlock, readTableDayBlock, readTableNumberBlock } from '@/services/lego_blocks/units/tableEditBlock'

const layoutOf = vi.hoisted(() => ({ isPhone: false }))
vi.mock('@/components/lego_blocks/hooks/useTabLayoutBlock', () => ({ useTabLayoutBlock: () => ({ isPhone: layoutOf.isPhone, isDesktopApp: true }) }))
vi.mock('@/services/lego_blocks/units/regionFormatBlock', async original => ({ ...await original<object>(), appLocaleBlock: () => 'en-US' }))
afterEach(() => { cleanup(); localStorage.clear(); layoutOf.isPhone = false })

// Made-up plants, nothing of anyone's.
interface Plant { id: string; name: string; bed: string; sown: string | null; kg: number | null; note: string }
const PLANTS: Plant[] = [
  { id: 'a', name: 'Tomato', bed: 'north', sown: '2026-03-02', kg: 4.5, note: 'Tall' },
  { id: 'b', name: 'Basil', bed: 'south', sown: '2026-03-20', kg: 1.5, note: '' },
  { id: 'c', name: 'Leek', bed: 'north', sown: '2026-05-01', kg: 3, note: '' },
]
const BEDS: Record<string, string> = { north: 'North bed', south: 'South bed' }
let drawn = 0
const COLUMNS: Array<DataTableColumnBlock<Plant>> = [
  { key: 'name', header: 'Plant', edit: { required: true } },
  { key: 'bed', header: 'Bed', edit: { choices: ['north', 'south'], required: true }, filterLabel: bed => BEDS[bed], cell: plant => BEDS[plant.bed] },
  { key: 'sown', header: 'Sown', edit: true },
  { key: 'kg', header: 'Harvest', align: 'right', edit: true, formatValue: kg => `${kg} kg`, cell: (plant) => { drawn += 1; return plant.kg === null ? null : `${plant.kg} kg` } },
  { key: 'note', header: 'Note' },
]
const keyOf = (plant: Plant) => plant.id
const saved = vi.fn<(edits: Array<DataTableEditBlock<Plant>>) => void>()
let change: (next: (rows: Plant[]) => Plant[]) => void = () => {}
function Garden(extra: Partial<Parameters<typeof DataTableBlock<Plant>>[0]>) {
  const [rows, setRows] = useState(PLANTS)
  change = setRows
  return (
    <DataTableBlock
      rows={rows}
      columns={COLUMNS}
      rowKey={keyOf}
      onEdit={(edits) => {
        saved(edits)
        setRows(before => before.map((row) => { const edit = edits.find(one => one.row.id === row.id); return edit ? { ...row, ...edit.values } : row }))
      }}
      {...extra}
    />
  )
}
const box = () => screen.getByRole('group', { name: /^Table:/ })
const cell = (line: number, column: number) => document.querySelector(`tr[data-line="${line}"] > td[data-col="${column}"]`)!
const pick = (line: number, column: number) => { fireEvent.pointerDown(cell(line, column), { button: 0 }); fireEvent.pointerUp(cell(line, column)) }
const paste = (text: string) => fireEvent.paste(box(), { clipboardData: { getData: () => text } })
const undo = (extra = {}) => act(async () => { fireEvent.keyDown(box(), { key: 'z', metaKey: true, ...extra }) })
const said = () => [...document.querySelectorAll('[role="status"]')].map(one => one.textContent).join('')
const editor = () => document.querySelector<HTMLInputElement>('.ltm-table-editor')!
const type = (words: string, key = 'Enter') => {
  const field = editor()
  fireEvent.change(field, { target: { value: words } })
  fireEvent.keyDown(field, { key })
}
afterEach(() => { saved.mockClear() })

describe('what is typed, read as the column stores it', () => {
  it('days as people write them', () => {
    const now = new Date(2026, 11, 23)
    for (const words of ['Dec 3', 'December 3, 2026', '3 dec 2026', 'Dec. 3rd', '2026-12-03', '12/3/2026', '12/3/26', '12/3']) expect([words, readTableDayBlock(words, now)]).toEqual([words, '2026-12-03'])
    for (const words of ['Feb 30', '13/13/2026', 'soon', '3', 'Dec', 'Dec 3 2026 5']) expect([words, readTableDayBlock(words, now)]).toEqual([words, undefined])
  })

  it('figures, with the column\'s own unit and no other', () => {
    const kg = (value: number) => `${value.toFixed(1)} kg`
    const money = (value: number) => `$${value.toFixed(2)}`
    const share = (value: number) => `${value * 100}%`
    expect([readTableNumberBlock('1,204.50'), readTableNumberBlock('-3'), readTableNumberBlock('1e3'), readTableNumberBlock('.5')]).toEqual([1204.5, -3, 1000, 0.5])
    expect([readTableNumberBlock('43.9 KG', kg), readTableNumberBlock('$1,204', money), readTableNumberBlock('($12)', money), readTableNumberBlock('40%', share)]).toEqual([43.9, 1204, -12, 0.4])
    expect([readTableNumberBlock('43.9 lb', kg), readTableNumberBlock('€5', money), readTableNumberBlock('40%'), readTableNumberBlock('1,2'), readTableNumberBlock('12 to 14'), readTableNumberBlock('tall')]).toEqual(Array(6).fill(undefined))
  })

  it('a sheet\'s clipboard, a cell with a line break whole', () => {
    expect(pastedCellsBlock('a\tb\r\nc\t\r\n')).toEqual([['a', 'b'], ['c', '']])
    expect(pastedCellsBlock('"two\nlines ""q"""\tx')).toEqual([['two\nlines "q"', 'x']])
    expect(pastedCellsBlock('5" pot\n"6"" pot')).toEqual([['5" pot'], ['"6"" pot']])
  })
})

describe('changing cells', () => {
  it('a double-click types in the cell, keeps what fits, and draws only that row again', () => {
    render(<Garden />)
    drawn = 0
    fireEvent.doubleClick(cell(1, 3))
    expect(drawn).toBe(0)
    type('2 kg')
    expect(saved).toHaveBeenCalledWith([{ row: PLANTS[1], values: { kg: 2 } }])
    expect(cell(1, 3).textContent).toBe('2 kg')
    expect(drawn).toBe(1)
    expect(document.querySelector('.ltm-table-editor')).toBeNull()
  })

  it('refuses what does not fit, says so, and Escape changes nothing', () => {
    render(<Garden />)
    fireEvent.doubleClick(cell(0, 3))
    type('tall')
    expect(said()).toContain('“tall” does not fit here')
    fireEvent.doubleClick(cell(0, 3))
    type('9', 'Escape')
    expect(saved).not.toHaveBeenCalled()
    expect(cell(0, 3).textContent).toBe('4.5 kg')
  })

  it('shows a day as people write it, begins anew with a letter, and goes on with Tab', () => {
    render(<Garden />)
    pick(0, 2)
    fireEvent.keyDown(box(), { key: 'F2' })
    expect(document.querySelector<HTMLInputElement>('.ltm-table-editor')!.value).toBe('Mar 2, 2026')
    type('Apr 5, 2026', 'Tab')
    expect(cell(0, 2).textContent).toBe(formatTabDayBlock('2026-04-05'))
    expect(screen.getByRole('textbox', { name: 'Harvest' })).toBeTruthy()
    type('4.5', 'Escape')
    fireEvent.keyDown(box(), { key: '7' })
    expect(document.querySelector<HTMLInputElement>('.ltm-table-editor')!.value).toBe('7')
  })

  it('offers a column\'s choices in a menu', () => {
    render(<Garden />)
    fireEvent.doubleClick(cell(0, 1))
    fireEvent.click(within(screen.getByRole('menu')).getByRole('menuitem', { name: /South bed/ }))
    expect(cell(0, 1).textContent).toBe('South bed')
  })

  it('opens the row instead where the cell cannot be changed, and has no typing without `onEdit`', () => {
    const open = vi.fn()
    render(<Garden onRowClick={open} />)
    fireEvent.click(cell(0, 4))
    fireEvent.doubleClick(cell(0, 4))
    expect(open).toHaveBeenCalledTimes(1)
    cleanup()
    render(<Garden onRowClick={open} onEdit={undefined} />)
    fireEvent.click(cell(0, 3))
    fireEvent.doubleClick(cell(0, 3))
    expect(open).toHaveBeenCalledTimes(2)
    expect(document.querySelector('.ltm-table-editor')).toBeNull()
  })
})

describe('pasting and taking back', () => {
  it('pastes a block: what fits, in one change; the rest is counted and stays', async () => {
    render(<Garden />)
    pick(0, 1)
    paste('South bed\tJun 1, 2026\t7\tx\nwest\tsoon\t8 kg\tx\n')
    expect(saved).toHaveBeenCalledTimes(1)
    expect(saved.mock.calls[0][0].map(edit => edit.values)).toEqual([{ bed: 'south', sown: '2026-06-01', kg: 7 }, { kg: 8 }])
    expect(said()).toContain('Pasted 4 cells. 2 did not fit and stayed as they were. 2 cannot be changed. ⌘Z undoes it')
    await undo()
    expect([cell(0, 1), cell(0, 2), cell(0, 3), cell(1, 3)].map(one => one.textContent)).toEqual(['North bed', formatTabDayBlock('2026-03-02'), '4.5 kg', '1.5 kg'])
    await undo({ shiftKey: true })
    expect(cell(1, 3).textContent).toBe('8 kg')
  })

  it('takes a paste that the browser sends from inside the table, as after typing in a cell', () => {
    render(<Garden />)
    pick(0, 3)
    fireEvent.paste(document.querySelector('table')!, { clipboardData: { getData: () => '6' } })
    expect(cell(0, 3).textContent).toBe('6 kg')
  })

  it('fills a selection with one value, and says what fell outside', () => {
    render(<Garden />)
    pick(0, 3)
    fireEvent.pointerDown(cell(2, 3), { button: 0, shiftKey: true })
    paste('5')
    expect([0, 1, 2].map(line => cell(line, 3).textContent)).toEqual(['5 kg', '5 kg', '5 kg'])
    pick(2, 3)
    paste('6\n7\n8')
    expect(said()).toContain('Pasted 1 cell. 2 fell outside the table')
  })

  it('empties with Delete, but not a cell the row cannot do without', () => {
    render(<Garden />)
    pick(0, 1)
    fireEvent.pointerDown(cell(0, 3), { button: 0, shiftKey: true })
    fireEvent.keyDown(box(), { key: 'Delete' })
    expect(saved.mock.calls[0][0][0].values).toEqual({ sown: null, kg: null })
    expect(said()).toContain('Emptied 2 cells. 1 cell cannot be empty')
  })

  it('does not write over what someone else changed since', async () => {
    render(<Garden />)
    pick(0, 3)
    paste('6\n7')
    act(() => change(rows => rows.map(row => (row.id === 'a' ? { ...row, kg: 99 } : row))))
    await undo()
    expect([cell(0, 3), cell(1, 3)].map(one => one.textContent)).toEqual(['99 kg', '1.5 kg'])
    expect(said()).toContain('1 cell changed since and stayed')
  })

  it('says a save that failed, and keeps nothing of it to take back', async () => {
    render(<Garden onEdit={() => Promise.reject(new Error('The disk is full'))} />)
    fireEvent.doubleClick(cell(0, 3))
    await act(async () => { type('6') })
    expect(said()).toContain('Not saved: The disk is full')
    expect(cell(0, 3).textContent).toBe('4.5 kg')
    await undo()
    expect(said()).toContain('Nothing to undo')
  })

  it('keeps what was typed when the page goes away under it', () => {
    const { unmount } = render(<Garden />)
    fireEvent.doubleClick(cell(0, 3))
    fireEvent.change(editor(), { target: { value: '7' } })
    unmount()
    expect(saved).toHaveBeenLastCalledWith([{ row: PLANTS[0], values: { kg: 7 } }])
  })

  it('keeps a single digit that opened the field by being typed, once, also in React\'s strict mode', () => {
    const { unmount } = render(<StrictMode><Garden /></StrictMode>)
    pick(0, 3)
    fireEvent.keyDown(box(), { key: '7' })
    expect(editor().value).toBe('7')
    expect(saved).not.toHaveBeenCalled()
    unmount()
    expect(saved).toHaveBeenCalledTimes(1)
    expect(saved).toHaveBeenLastCalledWith([{ row: PLANTS[0], values: { kg: 7 } }])
  })

  it('goes with its row when a row comes in above it meanwhile', () => {
    render(<Garden />)
    fireEvent.doubleClick(cell(1, 3))
    fireEvent.change(editor(), { target: { value: '7' } })
    act(() => change(rows => [{ id: 'n', name: 'New', bed: 'north', sown: null, kg: 1, note: '' }, ...rows]))
    expect(editor().value).toBe('7')
    fireEvent.keyDown(editor(), { key: 'Enter' })
    expect(saved).toHaveBeenLastCalledWith([{ row: PLANTS[1], values: { kg: 7 } }])
  })

  it('keeps the selection on its row when the change moves it', () => {
    render(<Garden initialSort={{ key: 'kg', direction: 'desc' }} />)
    fireEvent.doubleClick(cell(0, 3))
    type('1')
    expect(cell(2, 0).textContent).toBe('Tomato')
    const data: Record<string, string> = {}
    fireEvent.copy(box(), { clipboardData: { setData: (kind: string, value: string) => { data[kind] = value } } })
    expect(data['text/plain']).toBe('1')
  })
})

describe('on a phone', () => {
  const cards = () => [...document.querySelectorAll('tr[data-table-card]')]
  it('each row is a card: the name, a figure beside it with its heading, the rest under it; pressing it opens the row', () => {
    layoutOf.isPhone = true
    const open = vi.fn()
    render(<Garden onRowClick={open} />)
    expect(cards()[0].textContent).toBe(`TomatoHarvest4.5 kgNorth bedSown ${formatTabDayBlock('2026-03-02')}Tall`)
    // A card has no box for what is not there.
    expect(cards()[1].textContent).toBe(`BasilHarvest1.5 kgSouth bedSown ${formatTabDayBlock('2026-03-20')}`)
    fireEvent.click(cards()[0])
    expect(open).toHaveBeenCalledWith(PLANTS[0])
    expect(document.querySelector('thead')).toBeNull()
  })

  it('a long press, or a tap where nothing opens, shows every column', () => {
    layoutOf.isPhone = true
    render(<Garden columns={COLUMNS.map(column => (column.key === 'sown' ? { ...column, hideOnPhone: true } : column))} />)
    expect(cards()[0].textContent).not.toContain(formatTabDayBlock('2026-03-02'))
    fireEvent.click(cards()[0])
    expect(within(screen.getByRole('dialog', { name: 'Quick look' })).getByText(formatTabDayBlock('2026-03-02'))).toBeTruthy()
  })

  it('says a group\'s totals by name, as there are no columns to stand under', () => {
    layoutOf.isPhone = true
    render(<Garden groups={[{ id: 'north', label: 'North', totals: { kg: '7.5 kg' } }, { id: 'south', label: 'South' }]} groupOf={plant => plant.bed} />)
    expect(document.querySelector('tbody tr')!.textContent).toBe('North2Harvest 7.5 kg')
  })

  it('sorts from the Filter sheet, since cards have no headings', () => {
    layoutOf.isPhone = true
    const rows = Array.from({ length: 14 }, (_, at) => ({ ...PLANTS[0], id: `p${at}`, name: `Plant ${at}`, kg: at }))
    render(<Garden rows={rows} />)
    fireEvent.click(screen.getByRole('button', { name: 'Filter' }))
    fireEvent.click(screen.getByRole('button', { name: /^Sort by/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Harvest' }))
    expect(cards()[0].textContent).toContain('Plant 0')
    fireEvent.click(screen.getByRole('button', { name: /^Harvest/ }))
    expect(cards()[0].textContent).toContain('Plant 13')
  })
})
