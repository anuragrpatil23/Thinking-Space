// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DataTableBlock, type DataTableColumnBlock } from '@/kit/UIKit'
import { filterTableRowsBlock, setTableFilterBlock, tableFilterChoicesBlock, type TableFilterColumnBlock } from '@/services/lego_blocks/units/tableFiltersBlock'

vi.mock('@/components/lego_blocks/hooks/useTabLayoutBlock', () => ({ useTabLayoutBlock: () => ({ isPhone: false, isDesktopApp: true }) }))

afterEach(() => { cleanup(); localStorage.clear() })

// Made-up rows, nothing of anyone's.
interface Note { id: string; broker: string; day: string; state: string | null }
const ROWS: Note[] = [
  { id: 'n1', broker: 'Alpha', day: '2026-04-02', state: 'booked' },
  { id: 'n2', broker: 'Beta', day: '2026-04-01', state: null },
  { id: 'n3', broker: 'Alpha', day: '2025-12-30', state: 'failed' },
  { id: 'n4', broker: 'Gamma', day: '2026-04-02', state: 'booked' },
]
const FILTERS: Array<TableFilterColumnBlock<Note>> = [
  { key: 'broker', filterValue: row => row.broker },
  { key: 'day', filterValue: row => row.day },
  { key: 'state', filterValue: row => row.state },
]

describe('table filters: the rules', () => {
  it('keeps only the ticked values, and a blank is (Blanks)', () => {
    expect(filterTableRowsBlock(ROWS, FILTERS, { broker: ['Alpha', 'Gamma'] }).map(row => row.id)).toEqual(['n1', 'n3', 'n4'])
    expect(filterTableRowsBlock(ROWS, FILTERS, { state: [''] }).map(row => row.id)).toEqual(['n2'])
  })

  it('lists, with counts, only what the other columns leave, by stored value, (Blanks) last', () => {
    expect(tableFilterChoicesBlock(ROWS, FILTERS, {}, 'state')).toEqual([{ value: 'booked', count: 2 }, { value: 'failed', count: 1 }, { value: '', count: 1 }])
    expect(tableFilterChoicesBlock(ROWS, FILTERS, { broker: ['Alpha'] }, 'day').map(choice => choice.value)).toEqual(['2025-12-30', '2026-04-02'])
    // A column's own filter does not narrow its own list.
    expect(tableFilterChoicesBlock(ROWS, FILTERS, { broker: ['Alpha'] }, 'broker').map(choice => choice.value)).toEqual(['Alpha', 'Beta', 'Gamma'])
  })

  it('finds a row under each of several values, and counts it under each', () => {
    const several: Array<TableFilterColumnBlock<Note>> = [{ key: 'broker', filterValue: row => (row.id === 'n1' ? ['Alpha', 'Gamma'] : row.id === 'n2' ? [] : [row.broker]) }]
    expect(filterTableRowsBlock(ROWS, several, { broker: ['Gamma'] }).map(row => row.id)).toEqual(['n1', 'n4'])
    expect(filterTableRowsBlock(ROWS, several, { broker: [''] }).map(row => row.id)).toEqual(['n2'])
    expect(tableFilterChoicesBlock(ROWS, several, {}, 'broker')).toEqual([{ value: 'Alpha', count: 2 }, { value: 'Gamma', count: 2 }, { value: '', count: 1 }])
  })

  it('takes a column\'s filter away when everything is ticked again', () => {
    expect(setTableFilterBlock({ broker: ['Alpha'] }, 'broker', ['Alpha', 'Beta', 'Gamma'], ['Alpha', 'Beta', 'Gamma'])).toEqual({ broker: ['*all*'] })
    expect(setTableFilterBlock({}, 'broker', ['Beta'], ['Alpha', 'Beta'])).toEqual({ broker: ['Beta'] })
    expect(setTableFilterBlock({ broker: ['Beta'], day: ['x'] }, 'broker', null, [])).toEqual({ day: ['x'] })
  })
})

const COLUMNS: Array<DataTableColumnBlock<Note>> = [
  { key: 'id', header: 'Note' },
  { key: 'broker', header: 'Broker', filterValue: row => row.broker },
  { key: 'day', header: 'Trade date', filterValue: row => row.day, filterLabel: day => day.split('-').reverse().join('/') },
  { key: 'state', header: 'State', filterValue: row => row.state },
]
const ids = () => [...document.querySelectorAll('tbody tr')].map(row => row.querySelector('td')?.textContent).filter(Boolean)
const openMenu = (name: string) => fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${name}: sort, filter`) }))
const menu = () => screen.getByRole('dialog')
const tick = (name: string) => fireEvent.click(within(menu()).getByRole('checkbox', { name }))

describe('DataTableBlock: filters in the headings', () => {
  it('ticking values shows only their rows, and the line above says so', () => {
    render(<DataTableBlock rows={ROWS} columns={COLUMNS} rowKey={row => row.id} filterable />)
    openMenu('Broker')
    tick('Beta')
    tick('Gamma')
    expect(ids()).toEqual(['n2', 'n4'])
    expect(document.querySelector('.ltm-table-rows')?.textContent).toBe('2 of 4 rows')
    expect(screen.getByText(/Broker: Beta, Gamma/)).toBeTruthy()
  })

  it('a second column lists only what the first leaves, in the person\'s format, matching the stored value', () => {
    render(<DataTableBlock rows={ROWS} columns={COLUMNS} rowKey={row => row.id} filterable initialFilters={{ broker: ['Alpha'] }} />)
    openMenu('Trade date')
    const labels = within(menu()).getAllByRole('checkbox').map(box => box.getAttribute('aria-label'))
    expect(labels).toEqual(['All', '30/12/2025', '02/04/2026'])
    tick('30/12/2025')
    expect(ids()).toEqual(['n3'])
  })

  it('(Blanks) finds the empty ones; Clear all brings every row back; onFiltersChange gets the rows shown', () => {
    const told = vi.fn()
    render(<DataTableBlock rows={ROWS} columns={COLUMNS} rowKey={row => row.id} filterable onFiltersChange={told} />)
    openMenu('State')
    tick('(Blanks)')
    expect(ids()).toEqual(['n2'])
    expect(told).toHaveBeenLastCalledWith({ state: [''] }, [ROWS[1]])
    act(() => { fireEvent.pointerDown(document.body) })
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }))
    expect(ids()).toEqual(['n1', 'n2', 'n3', 'n4'])
    expect(told).toHaveBeenLastCalledWith({}, ROWS)
  })

  it('searches a long list of values, and sorts from the menu', () => {
    const many = Array.from({ length: 12 }, (_, at): Note => ({ id: `m${at}`, broker: `Broker ${at}`, day: '2026-04-02', state: null }))
    render(<DataTableBlock rows={many} columns={COLUMNS} rowKey={row => row.id} />)
    openMenu('Broker')
    fireEvent.change(within(menu()).getByPlaceholderText('Search'), { target: { value: '11' } })
    expect(within(menu()).getAllByRole('checkbox').map(box => box.getAttribute('aria-label'))).toEqual(['Broker 11'])
    fireEvent.click(within(menu()).getByRole('button', { name: 'Z to A' }))
    expect(ids()[0]).toBe('m11')
  })

  it('offers no values for the name, and no filter at all on a table that says so', () => {
    render(<DataTableBlock rows={ROWS} columns={COLUMNS} rowKey={row => row.id} />)
    openMenu('Note')
    expect(within(menu()).queryByText('Filter')).toBeNull()
    cleanup()
    render(<DataTableBlock rows={ROWS} columns={COLUMNS} rowKey={row => row.id} filterable={false} />)
    openMenu('Broker')
    expect(within(menu()).queryByText('Filter')).toBeNull()
    expect(within(menu()).getByText('Hide column')).toBeTruthy()
  })
})

describe('DataTableBlock: Filter on the bar', () => {
  const columns: Array<DataTableColumnBlock<Note>> = [
    { key: 'id', header: 'Note', filterValue: row => row.broker, filterBy: 'Broker' },
    { key: 'day', header: 'Trade date' },
    { key: 'state', header: 'State' },
    { key: 'never', header: 'Never filled' },
  ]
  const open = () => fireEvent.click(screen.getByRole('button', { name: /^Filter/ }))
  const listed = () => within(menu()).getAllByRole('button').map(button => button.textContent)

  it('lists every column with something to filter by, the first by what it names, and goes on to its values', () => {
    render(<DataTableBlock rows={ROWS} columns={columns} rowKey={row => row.id} tools />)
    open()
    expect(listed()).toEqual(['Broker', 'Trade date', 'State'])
    fireEvent.click(within(menu()).getByRole('button', { name: 'Broker' }))
    tick('Alpha')
    expect(ids()).toEqual(['n1', 'n3'])
    fireEvent.click(within(menu()).getByRole('button', { name: /back to all columns/ }))
    expect(listed()[0]).toBe('BrokerAlpha')
    expect(screen.getByRole('button', { name: 'Filter, 1 on' })).toBeTruthy()
  })

  it('says what is on in a line where a press opens it again, a hidden column\'s too', () => {
    render(<DataTableBlock rows={ROWS} columns={columns} rowKey={row => row.id} tools initialFilters={{ id: ['Alpha'], state: ['booked'] }} />)
    openMenu('State')
    fireEvent.click(screen.getByRole('button', { name: 'Hide column' }))
    expect(ids()).toEqual(['n1'])
    const line = within(screen.getByRole('group', { name: 'Filters' }))
    fireEvent.click(line.getByRole('button', { name: 'State: booked' }))
    expect(within(menu()).getByRole('checkbox', { name: 'booked' }).getAttribute('aria-checked')).toBe('true')
    fireEvent.click(line.getByRole('button', { name: 'Clear the filter on Broker' }))
    expect(ids()).toEqual(['n1', 'n4'])
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }))
    expect(screen.queryByRole('group', { name: 'Filters' })).toBeNull()
    expect(ids()).toHaveLength(4)
  })

  it('is not there with nothing to filter by, or on a table that wants none', () => {
    render(<DataTableBlock rows={ROWS} columns={[{ key: 'id', header: 'Note' }]} rowKey={row => row.id} tools />)
    expect(screen.queryByRole('button', { name: 'Filter' })).toBeNull()
    cleanup()
    render(<DataTableBlock rows={ROWS} columns={columns} rowKey={row => row.id} tools filterable={false} />)
    expect(screen.queryByRole('button', { name: 'Filter' })).toBeNull()
  })
})
