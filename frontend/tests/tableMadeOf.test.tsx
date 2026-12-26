// @vitest-environment jsdom
// What a figure is made of: the card with its rows, and whether they come to it.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DataTableBlock, SummaryPanelBlock, TableNameCellBlock, type DataTableColumnBlock, type MadeOfBlock } from '@/kit/UIKit'
import { madeOfSumBlock } from '@/services/lego_blocks/units/madeOfBlock'

const layoutOf = vi.hoisted(() => ({ isPhone: false }))
vi.mock('@/components/lego_blocks/hooks/useTabLayoutBlock', () => ({ useTabLayoutBlock: () => ({ isPhone: layoutOf.isPhone, isDesktopApp: true }) }))
beforeEach(() => localStorage.clear())
afterEach(() => { cleanup(); layoutOf.isPhone = false })

// A made-up garden, nothing of anyone's.
interface Bed { id: string; side: string; kg: number; picked: Array<[string, number]> }
const BEDS: Bed[] = [
  { id: 'Wall', side: 'North', kg: 12, picked: [['Beans', 5], ['Peas', 7]] },
  { id: 'Gate', side: 'North', kg: 30, picked: [['Squash', 18]] },
  { id: 'Pond', side: 'South', kg: 4, picked: [] },
]
const kilos = (kg: number) => `${kg} kg`
const opened = vi.fn()
const madeOf = (bed: Bed) => (bed.picked.length === 0 ? null : (): MadeOfBlock => ({
  title: `${bed.id} · June`, amount: bed.kg, format: kilos,
  rows: bed.picked.map(([label, amount]) => ({ id: label, label, amount, onOpen: () => opened(label) })),
}))
const COLUMNS: Array<DataTableColumnBlock<Bed>> = [{ key: 'id', header: 'Bed' }, { key: 'side', header: 'Side' }, { key: 'kg', header: 'June', align: 'right', formatValue: kilos, madeOf }]
const draw = (more: Partial<Parameters<typeof DataTableBlock<Bed>>[0]> = {}) => render(<DataTableBlock rows={BEDS} columns={COLUMNS} rowKey={bed => bed.id} tools {...more} />)
const cellOf = (words: string) => screen.getAllByText(words).map(each => each.closest('td')!).find(cell => cell?.hasAttribute('data-made-of'))!
const card = () => screen.getByRole('dialog', { name: /^What makes up/ })
const openCell = (words: string) => { fireEvent.contextMenu(cellOf(words)); fireEvent.click(screen.getByRole('menuitem', { name: `What makes up ${words}` })) }

describe('whether the rows come to the figure', () => {
  const of = (amount: number, amounts: Array<number | null>, more: Partial<MadeOfBlock> = {}): MadeOfBlock => ({ title: 'x', amount, rows: amounts.map((one, at) => ({ id: String(at), label: 'x', amount: one })), ...more })
  it('allows for rounding, and for no more', () => {
    expect(madeOfSumBlock(of(0.3, [0.1, 0.2]))!.left).toBe(0)
    expect(madeOfSumBlock(of(10, [3.33, 3.33, 3.33]))!.left).toBe(0)
    expect(madeOfSumBlock(of(10, [3.33, 3.33, 3.3]))!.left).toBeCloseTo(0.04)
    expect(madeOfSumBlock(of(5, [4, 3, null]))).toEqual({ sum: 7, left: -2 })
    // Written in whole kilos, 11.6 is 12.
    expect(madeOfSumBlock(of(12, [5.8, 5.8], { format: kg => `${Math.round(kg)} kg` }))!.left).toBe(0)
    expect(madeOfSumBlock(of(4, [2, 6], { addsUp: false }))).toBeNull()
  })
})

describe('a figure in a table', () => {
  it('has a dotted line where it can say it, and a right-click opens the card with its rows added up', () => {
    draw()
    expect(document.querySelectorAll('td[data-made-of]')).toHaveLength(2)
    openCell('12 kg')
    expect(card().textContent).toContain('Wall · June12 kg')
    expect(card().textContent).toContain('2 rowsThey come to 12 kg')
    fireEvent.click(within(card()).getByRole('button', { name: /Peas/ }))
    expect(opened).toHaveBeenCalledWith('Peas')
    expect(screen.queryByRole('dialog', { name: /^What makes up/ })).toBeNull()
  })

  it('says how much is not in the rows', () => {
    draw()
    openCell('30 kg')
    expect(card().textContent).toContain('1 row, 18 kg12 kg not in these rows')
  })

  it('leaves the click as it was: it opens the row', () => {
    const onRowClick = vi.fn()
    draw({ onRowClick })
    fireEvent.click(cellOf('12 kg'))
    expect(onRowClick).toHaveBeenCalledWith(BEDS[0])
  })

  it('says how in a hint, until it was done once', () => {
    draw()
    const hint = () => { const cell = cellOf('12 kg'); fireEvent.pointerOver(cell); return cell.title }
    expect(hint()).toBe('Right-click to see what makes this up')
    openCell('12 kg')
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(hint()).toBe('')
    expect(cellOf('12 kg')).toBeTruthy()
  })

  it('opens the sum of a group by itself, one step further into a row, and back', () => {
    draw()
    fireEvent.click(screen.getByRole('button', { name: /^Group/ }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Side' }))
    fireEvent.contextMenu(cellOf('42 kg'))
    expect(card().textContent).toContain('North · June42 kg')
    expect(card().textContent).toContain('They come to 42 kg')
    fireEvent.click(within(card()).getByRole('button', { name: /Gate/ }))
    expect(card().textContent).toContain('12 kg not in these rows')
    fireEvent.click(within(card()).getByRole('button', { name: 'Back to North · June' }))
    expect(card().textContent).toContain('They come to 42 kg')
  })

  it('names its rows as the table does, also where a cell draws the name', () => {
    const columns: typeof COLUMNS = [{ ...COLUMNS[0], cell: bed => <TableNameCellBlock name={bed.id} under="3 plants" /> }, ...COLUMNS.slice(1)]
    draw({ columns, groups: [{ id: 'North', label: 'North', totals: { kg: '42 kg' } }], groupOf: bed => bed.side })
    fireEvent.contextMenu(cellOf('42 kg'))
    expect(within(card()).getByRole('button', { name: /^Wall/ })).toBeTruthy()
  })

  it("says nothing of a page's own total that is no sum, but shows it and its rows", () => {
    const groups = [{ id: 'North', label: 'North', totals: { kg: '21 kg' } }, { id: 'South', label: 'South' }]
    draw({ groups, groupOf: bed => bed.side, groupName: 'Side' })
    fireEvent.contextMenu(cellOf('21 kg'))
    expect(card().textContent).toContain('North · June21 kg')
    expect(card().textContent).toMatch(/2 rows$/)
  })

  it('is one press away on a phone, in the quick look of its card', () => {
    layoutOf.isPhone = true
    draw()
    expect(screen.getByText('12 kg').className).toContain('decoration-dotted')
    expect(screen.getByText('4 kg').className).not.toContain('decoration-dotted')
    fireEvent.contextMenu(screen.getByText('Wall'))
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Quick look' })).getByRole('button', { name: '12 kg' }))
    expect(card().textContent).toContain('They come to 12 kg')
  })
})

it("a figure of a page's summary opens with a click, across and not", () => {
  for (const across of [true, false]) {
    render(<SummaryPanelBlock across={across} label="Picked" value="46 kg" madeOf={() => ({ title: 'Picked', amount: 46, format: kilos, rows: BEDS.map(bed => ({ id: bed.id, label: bed.id, amount: bed.kg })) })} rows={[{ label: 'Wall', value: '12 kg', madeOf: madeOf(BEDS[0])! }, { label: 'Beds', value: '3' }]} />)
    expect(screen.queryByRole('button', { name: '3' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: '46 kg' }))
    expect(card().textContent).toContain('3 rowsThey come to 46 kg')
    cleanup()
  }
})
