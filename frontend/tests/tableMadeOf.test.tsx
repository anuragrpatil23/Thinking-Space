// @vitest-environment jsdom
// What a figure is made of: the card with its rows, and whether they come to it.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TabWorkspaceBlock, DataTableBlock, SummaryPanelBlock, TableNameCellBlock, type DataTableColumnBlock, type MadeOfBlock } from '@/kit/UIKit'
import { MemoryRouter, useNavigate } from 'react-router-dom'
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

describe('rows under heads', () => {
  const headed = (): MadeOfBlock => ({ title: 'Income', amount: 30, format: kilos, rows: [
    { id: 'a', label: 'July', group: 'Interest', amount: 5 }, { id: 'b', label: 'Bank', group: 'Dividends', amount: 18 },
    { id: 'c', label: 'June', group: 'Interest', amount: 7 },
  ] })
  it('have a subtotal each, in the card and in the table of the panel, and the figure is held against all of them', async () => {
    render(<SummaryPanelBlock label="Income" value="30 kg" madeOf={headed} />)
    fireEvent.click(screen.getByRole('button', { name: '30 kg' }))
    expect(card().textContent).toMatch(/Interest12 kg.*July5 kg.*June7 kg.*Dividends18 kg.*Bank18 kg.*They come to 30 kg/)
    fireEvent.click(screen.getByRole('button', { name: 'Open as a panel' }))
    const table = await screen.findByRole('table')
    expect(table.textContent).toMatch(/Interest.*12 kg.*July.*June.*Dividends.*18 kg.*Bank/)
  })
})

describe('the rest of the row', () => {
  it('stands under the split, and another figure there takes the place of this one', () => {
    draw({ columns: [...COLUMNS, { key: 'july', header: 'July', align: 'right', cell: () => '7 kg', madeOf: () => () => ({ title: 'July', amount: 7, rows: [{ id: 'a', label: 'Corn', amount: 7 }] }) }, { key: 'soil', header: 'Soil', cell: () => 'loam', hideOnPhone: true }] })
    openCell('12 kg')
    expect(card().textContent).toMatch(/They come to 12 kg.*SideNorth.*July7 kg.*Soilloam/)
    fireEvent.click(within(card()).getByRole('button', { name: '7 kg' }))
    expect(card().textContent).toMatch(/Corn.*SideNorth.*June12 kg/)
    expect(screen.queryByRole('button', { name: /^Back to/ })).toBeNull()
  })

  it('leaves it in reach under a long split', () => {
    draw({ columns: [...COLUMNS.slice(0, 2), { ...COLUMNS[2], madeOf: bed => () => ({ title: 'June', amount: bed.kg, rows: Array.from({ length: 30 }, (_, at) => ({ id: String(at), label: `day ${at}`, amount: at })) }) }] })
    openCell('12 kg')
    expect(within(card()).getAllByText(/^day /)).toHaveLength(8)
    expect(card().textContent).toContain('30 rows')
    fireEvent.click(within(card()).getByRole('button', { name: 'Show 22 more' }))
    expect(within(card()).getAllByText(/^day /)).toHaveLength(30)
  })
})

describe('the panel over the page', () => {
  const papers = (bed: Bed) => [{ id: 'slip', label: `slip of ${bed.id}`, draw: () => <p>weighed by hand</p> }]
  const Tab = ({ rows }: { rows: Bed[] }) => (
    <MemoryRouter><TabWorkspaceBlock tab="garden" title="Garden">
      <DataTableBlock rows={rows} columns={COLUMNS} rowKey={bed => bed.id} rowPapers={papers} groups={[{ id: 'North', label: 'North', totals: { kg: '42 kg' } }]} groupOf={bed => bed.side} tools />
    </TabWorkspaceBlock></MemoryRouter>
  )
  const panel = () => screen.getByRole('dialog', { name: 'What makes this up' })
  const toPanel = () => fireEvent.click(screen.getByRole('button', { name: 'Open as a panel' }))
  const onlyNorth = BEDS.slice(0, 2)

  it('takes the way down so far, shows the papers, and each step before is a way back', async () => {
    render(<Tab rows={onlyNorth} />)
    fireEvent.contextMenu(cellOf('42 kg'))
    fireEvent.click(within(card()).getByRole('button', { name: /^Wall/ }))
    expect(card().textContent).toContain('slip of Wall')
    expect(card().textContent).not.toContain('weighed by hand')
    toPanel()
    expect(screen.getAllByRole('dialog')).toHaveLength(1)
    expect(panel().textContent).toContain('Wall · June12 kg')
    expect(await screen.findByText('weighed by hand')).toBeTruthy()
    fireEvent.click(within(panel()).getByRole('button', { name: 'North · June' }))
    expect(panel().textContent).toContain('They come to 42 kg')
  })

  it('has the rows as a table, those of a sum with the columns they came from, and a row leads on', async () => {
    render(<Tab rows={onlyNorth} />)
    fireEvent.click(cellOf('42 kg').querySelector('span')!)
    toPanel()
    const table = await within(panel()).findByRole('table')
    expect(within(table).getAllByRole('columnheader').map(head => head.textContent)).toEqual(['Bed', 'Side', 'June'])
    expect(panel().textContent).toContain('They come to 42 kg')
    fireEvent.click(within(table).getByText('Gate'))
    expect(panel().textContent).toContain('12 kg not in these rows')
    expect((await within(panel()).findAllByRole('columnheader')).map(head => head.textContent)).toEqual(['What', 'Amount'])
  })

  it('stays under what a row opens over the page, and goes when the page goes to another place', async () => {
    const onOpen = vi.fn()
    let go: (to: string) => void = () => {}
    const Go = () => { go = useNavigate(); return null }
    render(<MemoryRouter initialEntries={['/a?place=1']}><Go /><SummaryPanelBlock madeOfIn="panel" label="Picked" value="5 kg" madeOf={() => ({ title: 'Picked', amount: 5, rows: [{ id: 'a', label: 'Peas', amount: 5, onOpen }] })} /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: '5 kg' }))
    fireEvent.click(within(await within(panel()).findByRole('table')).getByText('Peas'))
    expect(onOpen).toHaveBeenCalled()
    expect(panel()).toBeTruthy()
    act(() => go('/a?place=2'))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it("shows the tab's own form, with a way back to the step before", async () => {
    render(<SummaryPanelBlock madeOfIn="panel" label="Picked" value="5 kg" madeOf={() => ({ title: 'Picked', amount: 5, rows: [{ id: 'a', label: 'Peas', amount: 5, madeOf: () => ({ title: 'Correct Peas', draw: onBack => <button type="button" onClick={onBack}>Save it</button> }) }] })} />)
    fireEvent.click(screen.getByRole('button', { name: '5 kg' }))
    fireEvent.click(within(await within(panel()).findByRole('table')).getByText('Peas'))
    fireEvent.click(within(panel()).getByRole('button', { name: 'Save it' }))
    expect(panel().textContent).toContain('They come to 5')
  })

  it('opens at once where the tab says so, and a quick look stays a card', () => {
    draw({ madeOfIn: 'panel' })
    fireEvent.click(screen.getByText('12 kg'))
    expect(panel().textContent).toContain('They come to 12 kg')
    expect(screen.queryByRole('button', { name: 'Open as a panel' })).toBeNull()
    fireEvent.click(within(panel()).getByRole('button', { name: 'Close' }))
    cleanup()
    render(<SummaryPanelBlock madeOfIn="panel" label="Picked" rows={[{ label: 'Wall', value: '12 kg', madeOf: madeOf(BEDS[0])! }]} />)
    fireEvent.click(screen.getByRole('button', { name: '12 kg' }))
    expect(panel().textContent).toContain('They come to 12 kg')
    cleanup()
    layoutOf.isPhone = true
    draw({ madeOfIn: 'panel' })
    fireEvent.contextMenu(screen.getByText('Wall'))
    expect(screen.getByRole('dialog', { name: 'Quick look' })).toBeTruthy()
  })

  it('says what is so now while its rows change, and closes', () => {
    const { rerender } = render(<Tab rows={onlyNorth} />)
    openCell('30 kg')
    toPanel()
    expect(panel().textContent).toContain('12 kg not in these rows')
    rerender(<Tab rows={[BEDS[0], { ...BEDS[1], picked: [['Squash', 18], ['Corn', 12]] }]} />)
    expect(panel().textContent).toContain('They come to 30 kg')
    fireEvent.click(within(panel()).getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog')).toBeNull()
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

  it('opens by a click on the number itself; beside it the click is the row\'s', () => {
    const onRowClick = vi.fn()
    draw({ onRowClick })
    fireEvent.click(cellOf('12 kg'))
    expect(onRowClick).toHaveBeenCalledWith(BEDS[0])
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.click(screen.getByText('30 kg'))
    expect(onRowClick).toHaveBeenCalledTimes(1)
    expect(card().textContent).toContain('12 kg not in these rows')
  })

  it('opens a sum so too, and its group stays as it was', () => {
    draw({ groups: [{ id: 'North', label: 'North', totals: { kg: '42 kg' } }], groupOf: bed => bed.side, foldGroups: true, groupStartsOpen: () => true, rows: BEDS.slice(0, 2) })
    fireEvent.click(screen.getByText('42 kg'))
    expect(card().textContent).toContain('They come to 42 kg')
    expect(cellOf('12 kg')).toBeTruthy()
  })

  it('opens by a tap on a phone, and the card beside the number does what it did', () => {
    layoutOf.isPhone = true
    const onRowClick = vi.fn()
    draw({ onRowClick })
    fireEvent.click(screen.getByText('12 kg'))
    expect(onRowClick).not.toHaveBeenCalled()
    expect(card().textContent).toContain('They come to 12 kg')
  })

  it('says how in a hint, until it was done once', () => {
    draw()
    const hint = () => { const cell = cellOf('12 kg'); fireEvent.pointerOver(cell); return cell.title }
    expect(hint()).toBe('Click the number to see what makes it up')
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
    // In the same card, not one over the other.
    expect(screen.getByRole('dialog').textContent).toContain('They come to 12 kg')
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
