// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DataTableBlock, TableNameCellBlock, type DataTableColumnBlock } from '@/kit/UIKit'
import { untilDrawnBlock } from './helpers/untilDrawnBlock'
// The chart's code is loaded when a chart is first opened. Here it is loaded with the test, whose waits are then for the chart alone.
import '@/components/lego_blocks/units/ui/DataTableChartBlock'
import '@/components/lego_blocks/units/ui/ChartCanvasBlock'

const layoutOf = vi.hoisted(() => ({ isPhone: false }))
vi.mock('@/components/lego_blocks/hooks/useTabLayoutBlock', () => ({ useTabLayoutBlock: () => ({ isPhone: layoutOf.isPhone, isDesktopApp: true }) }))
afterEach(() => { cleanup(); localStorage.clear(); layoutOf.isPhone = false })

// Made-up beds, plants in them and pickings of those: two levels deep, nothing of anyone's.
// Only what is under a row has figures of its own; a bed's is their total.
interface Row { id: string; name: string; year: string; state: string; kg?: number; under?: Row[] }
const row = (id: string, state: string, kg: number | undefined, under?: Row[]): Row => ({ id, name: id, year: '2026', state, kg, under })
const ROWS: Row[] = [
  row('north', 'Dug', 6, [row('tomato', 'Growing', 5, [row('first picking', 'Eaten', 2), row('second picking', 'Stored', 3)]), row('basil', 'Growing', 1)]),
  row('south', 'Dug', 4, [row('leek', 'Eaten', 4)]),
  { ...row('pots', 'Empty', undefined), year: '2025' },
  { ...row('trellis', 'Dug', 9, [row('bean', 'Stored', 9)]), year: '2025' },
]
const COLUMNS: Array<DataTableColumnBlock<Row>> = [
  { key: 'name', header: 'Name' },
  { key: 'state', header: 'State' },
  { key: 'kg', header: 'Harvest', align: 'right', formatValue: kg => `${kg} kg` },
]
const hasUnder = (one: Row) => Boolean(one.under)
/** New objects each time, as a page may hand them out. */
const under = (one: Row, open: boolean) => (open ? (one.under ?? []).map(child => ({ ...child })) : [])
const table = (extra = {}) => <DataTableBlock rows={ROWS} columns={COLUMNS} rowKey={one => one.id} childrenOf={under} rowFolds={hasUnder} tools isTotalRow={hasUnder} {...extra} />
const names = () => [...document.querySelectorAll('tbody tr[data-line]')].map(line => line.querySelector('td')?.textContent)
const find = (words: string) => {
  if (!screen.queryByPlaceholderText('Find in the table')) fireEvent.click(screen.getByRole('button', { name: 'Find in the table' }))
  fireEvent.change(screen.getByPlaceholderText('Find in the table'), { target: { value: words } })
}
const lineOf = (name: string) => screen.getByText(name).closest('tr')!
const drag = (from: Element, to: Element) => { fireEvent.pointerDown(from, { button: 0 }); fireEvent.pointerMove(to); fireEvent.pointerUp(to) }

describe('a table with rows under rows looks at all of them', () => {
  it('Find brings up a row two levels down, unfolded, with what leads to it quiet and not counted', () => {
    render(table())
    expect(names()).toEqual(['north', 'south', 'pots', 'trellis'])
    find('second')
    expect(names()).toEqual(['north', 'tomato', 'second picking'])
    expect(document.querySelector('.ltm-table-rows')?.textContent).toBe('1 of 6 rows')
    expect(lineOf('north').className).toContain('text-muted-foreground')
    expect(lineOf('second picking').className).not.toContain('text-muted-foreground')
    find('')
    expect(names()).toEqual(['north', 'south', 'pots', 'trellis'])
  })

  it('counts the top rows alone where what is under them is a part of them', () => {
    render(table({ isTotalRow: undefined, countsTopRows: true, rowWord: 'beds' }))
    const said = () => document.querySelector('.ltm-table-rows')?.textContent
    expect(said()).toBe('4 beds')
    find('second')
    expect(said()).toBe('1 of 4 beds')
    find('nowhere')
    expect(screen.getByText('No beds match “nowhere”.')).toBeTruthy()
  })

  it('a parent that matches keeps what is under it, folded as it was; one unfolded for a search can be folded', () => {
    render(table())
    find('trellis')
    expect(names()).toEqual(['trellis'])
    fireEvent.click(screen.getByText('trellis'))
    expect(names()).toEqual(['trellis', 'bean'])
    find('picking')
    expect(names()).toEqual(['north', 'tomato', 'first picking', 'second picking'])
    fireEvent.click(screen.getByText('tomato'))
    expect(names()).toEqual(['north', 'tomato'])
  })

  it('filters and ranges go by every row, and their lists count every row', () => {
    render(table())
    fireEvent.click(screen.getByRole('button', { name: /^State: sort/ }))
    fireEvent.click(screen.getByRole('checkbox', { name: /Stored/ }))
    expect(names()).toEqual(['north', 'tomato', 'second picking', 'trellis', 'bean'])
    expect(document.querySelector('.ltm-table-rows')?.textContent).toBe('2 of 6 rows')
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }))
    fireEvent.keyDown(document.body, { key: 'Escape' })
    fireEvent.click(screen.getByRole('button', { name: /^Harvest: sort/ }))
    fireEvent.change(screen.getByLabelText('More than'), { target: { value: '8' } })
    expect(names()).toEqual(['trellis', 'bean'])
  })

  it('opens the groups that hold a match, and folds them again after it', () => {
    render(table({ groups: [{ id: '2026', label: 'This year' }, { id: '2025', label: 'Last year' }], groupOf: (one: Row) => one.year, foldGroups: true, groupStartsOpen: (id: string) => id === '2026' }))
    fireEvent.click(screen.getByText('This year'))
    expect(names()).toEqual([])
    find('bean')
    expect(names()).toEqual(['trellis', 'bean'])
    find('leek')
    expect(names()).toEqual(['south', 'leek'])
    find('')
    expect(names()).toEqual([])
  })

  it('knows what a column holds from the rows under others alone', () => {
    const only = [{ ...row('north', 'Dug', undefined, [row('tomato', 'Growing', 5)]) }]
    render(table({ rows: only }))
    fireEvent.click(screen.getByRole('button', { name: /^Harvest: sort/ }))
    expect(screen.getByLabelText('More than')).toBeTruthy()
  })
})

describe('a total is never added to what it totals', () => {
  it('in the bar', async () => {
    render(table({ rowStartsOpen: () => true }))
    // north 6, tomato 5 (totals), first picking 2, second picking 3, basil 1
    drag(document.querySelector('tr[data-line="0"] > td[data-col="2"]')!, document.querySelector('tr[data-line="4"] > td[data-col="2"]')!)
    await waitFor(() => expect(document.querySelector('[data-table-sum]')?.textContent).toContain('Total 6 kg'))
    expect(document.querySelector('[data-table-sum]')!.textContent).toContain('5 cells')
  })

  it('in the chart, which takes folded rows and groups too and says what it left out', async () => {
    render(table({ groups: [{ id: '2026', label: 'This year' }, { id: '2025', label: 'Last year' }], groupOf: (one: Row) => one.year, foldGroups: true, groupStartsOpen: () => false }))
    fireEvent.click(screen.getByRole('button', { name: /^State: sort/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Chart this column' }))
    await untilDrawnBlock(() => expect(screen.getByRole('heading', { name: 'Harvest by state' })).toBeTruthy())
    expect(screen.getByText('From all 6 rows shown, without 4 that total the rows under them')).toBeTruthy()
    // Stored: the second picking and the beans, both folded away.
    fireEvent.click(screen.getByRole('button', { name: 'Stored: 12 kg' }))
    await waitFor(() => expect(names()).toEqual(['north', 'tomato', 'second picking', 'trellis', 'bean']))
  })
})

const NAMED: Array<DataTableColumnBlock<Row>> = [
  { key: 'name', header: 'Name', cell: (one, place) => <TableNameCellBlock place={place} name={one.name} over={one.under ? 'Bed' : undefined} /> },
  ...COLUMNS.slice(1),
]

describe('a table with rows under rows does what a flat one does', () => {
  it('sorts what is under a row too, within its row', () => {
    render(table({ rowStartsOpen: () => true, initialSort: { key: 'kg', direction: 'desc' } }))
    expect(names()).toEqual(['trellis', 'bean', 'north', 'tomato', 'second picking', 'first picking', 'basil', 'south', 'leek', 'pots'])
  })

  it('sorts by the value a column stores, at every depth, when the row has no field of that name', () => {
    const columns = [COLUMNS[0], { key: 'weight', header: 'Weight', align: 'right' as const, value: (one: Row) => one.kg }]
    render(table({ columns, rowStartsOpen: () => true, initialSort: { key: 'weight', direction: 'desc' } }))
    expect(names()).toEqual(['trellis', 'bean', 'north', 'tomato', 'second picking', 'first picking', 'basil', 'south', 'leek', 'pots'])
  })

  it('folds by its arrow alone where a row that folds also opens', () => {
    const open = vi.fn()
    render(table({ columns: NAMED, onRowClick: open, foldsBy: () => 'arrow' }))
    fireEvent.click(within(lineOf('north')).getByRole('button', { name: 'Unfold' }))
    expect(screen.getByText('tomato')).toBeTruthy()
    expect(open).not.toHaveBeenCalled()
    fireEvent.click(screen.getByText('north'))
    expect(open).toHaveBeenCalledWith(ROWS[0])
    expect(screen.getByText('tomato')).toBeTruthy()
  })

  it('copies how deep a row lies, as spaces before its name', () => {
    render(table({ rowStartsOpen: () => true }))
    drag(lineOf('north').children[0], lineOf('first picking').children[0])
    const data: Record<string, string> = {}
    fireEvent.copy(document.querySelector('table')!, { clipboardData: { setData: (kind: string, value: string) => { data[kind] = value } } })
    expect(data['text/plain'].split('\n')).toEqual(['north', '    tomato', '        first picking'])
  })

  it('is cards on a phone, which fold and are set in', () => {
    layoutOf.isPhone = true
    render(table({ columns: NAMED }))
    const cards = () => [...document.querySelectorAll('tr[data-table-card]')]
    expect(cards()).toHaveLength(4)
    expect(cards()[0].getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(cards()[0])
    expect(cards()).toHaveLength(6)
    expect(cards()[1].querySelector('td')!.style.paddingLeft).toBe('30px')
  })

  it('unfolds a part of a row\'s own, asked for only while it is open and never counted as a row', () => {
    const part = vi.fn((one: Row, isOpen: boolean) => isOpen && <p>About {one.name}</p>)
    render(<DataTableBlock rows={ROWS} columns={COLUMNS} rowKey={one => one.id} rowFolds={() => true} rowPanel={part} tools rowWord="beds" />)
    expect(screen.queryByText('About north')).toBeNull()
    fireEvent.click(screen.getByText('north'))
    expect(screen.getByText('About north')).toBeTruthy()
    expect(names()).toEqual(['north', 'south', 'pots', 'trellis'])
    expect(document.querySelector('.ltm-table-rows')?.textContent).toBe('4 beds')
    fireEvent.click(screen.getByText('north'))
    expect(screen.queryByText('About north')).toBeNull()
  })

  it('counts every row, folded or not, and none that only says a total', () => {
    render(table())
    expect(document.querySelector('.ltm-table-rows')?.textContent).toBe('6 rows')
    fireEvent.click(screen.getByText('north'))
    expect(document.querySelector('.ltm-table-rows')?.textContent).toBe('6 rows')
  })
})
