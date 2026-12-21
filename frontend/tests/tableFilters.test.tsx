// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DataTableBlock, type DataTableColumnBlock } from '@/components/kit'
import { filterTableRowsBlock, setTableFilterBlock, tableFilterChoicesBlock, type TableFilterColumnBlock } from '@/services/lego_blocks/units/tableFiltersBlock'

vi.mock('@/components/lego_blocks/hooks/useTabLayoutBlock', () => ({ useTabLayoutBlock: () => ({ isPhone: false, isDesktopApp: true }) }))

afterEach(cleanup)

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

  it('takes a column\'s filter away when everything is ticked again', () => {
    expect(setTableFilterBlock({ broker: ['Alpha'] }, 'broker', ['Alpha', 'Beta', 'Gamma'], ['Alpha', 'Beta', 'Gamma'])).toEqual({})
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
const openMenu = (name: string) => fireEvent.click(screen.getByRole('button', { name: new RegExp(`^Filter by ${name}`) }))
const menu = () => screen.getByRole('dialog')
const tick = (name: string) => fireEvent.click(within(menu()).getByRole('checkbox', { name }))

describe('DataTableBlock: filters in the headings', () => {
  it('ticking values shows only their rows, and the line above says so', () => {
    render(<DataTableBlock rows={ROWS} columns={COLUMNS} rowKey={row => row.id} filterable />)
    openMenu('Broker')
    tick('Beta')
    tick('Gamma')
    expect(ids()).toEqual(['n1', 'n3'])
    expect(screen.getByText(/2 of 4 rows/)).toBeTruthy()
    expect(screen.getByText('Broker', { selector: 'span.text-foreground' })).toBeTruthy()
  })

  it('a second column lists only what the first leaves, in the person\'s format, matching the stored value', () => {
    render(<DataTableBlock rows={ROWS} columns={COLUMNS} rowKey={row => row.id} filterable initialFilters={{ broker: ['Alpha'] }} />)
    openMenu('Trade date')
    const labels = within(menu()).getAllByRole('checkbox').map(box => box.getAttribute('aria-label'))
    expect(labels).toEqual(['Select all', '30/12/2025', '02/04/2026'])
    tick('30/12/2025')
    expect(ids()).toEqual(['n1'])
  })

  it('(Blanks) finds the empty ones; Clear all brings every row back; onFiltersChange gets the rows shown', () => {
    const told = vi.fn()
    render(<DataTableBlock rows={ROWS} columns={COLUMNS} rowKey={row => row.id} filterable onFiltersChange={told} />)
    openMenu('State')
    tick('Select all')
    tick('(Blanks)')
    expect(ids()).toEqual(['n2'])
    expect(told).toHaveBeenLastCalledWith({ state: [''] }, [ROWS[1]])
    act(() => { fireEvent.pointerDown(document.body) })
    fireEvent.click(screen.getByRole('button', { name: 'Clear all' }))
    expect(ids()).toEqual(['n1', 'n2', 'n3', 'n4'])
    expect(told).toHaveBeenLastCalledWith({}, ROWS)
  })

  it('searches the values, and sorts from the menu', () => {
    render(<DataTableBlock rows={ROWS} columns={COLUMNS} rowKey={row => row.id} filterable />)
    openMenu('Broker')
    fireEvent.change(within(menu()).getByPlaceholderText('Search'), { target: { value: 'al' } })
    expect(within(menu()).getAllByRole('checkbox').map(box => box.getAttribute('aria-label'))).toEqual(['Select all search results', 'Alpha'])
    fireEvent.click(within(menu()).getByRole('button', { name: /Sort Z to A/ }))
    expect(ids()).toEqual(['n4', 'n2', 'n1', 'n3'])
  })

  it('has no filter mark on a column with no filterValue, or on a table that is not filterable', () => {
    render(<DataTableBlock rows={ROWS} columns={COLUMNS} rowKey={row => row.id} filterable />)
    expect(screen.queryByRole('button', { name: /^Filter by Note/ })).toBeNull()
    cleanup()
    render(<DataTableBlock rows={ROWS} columns={COLUMNS} rowKey={row => row.id} />)
    expect(screen.queryByRole('button', { name: /^Filter by/ })).toBeNull()
  })
})
