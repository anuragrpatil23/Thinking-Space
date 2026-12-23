// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DataTableBlock, type DataTableColumnBlock } from '@/components/kit'

vi.mock('@/components/lego_blocks/hooks/useTabLayoutBlock', () => ({ useTabLayoutBlock: () => ({ isPhone: false, isDesktopApp: true }) }))
afterEach(() => { cleanup(); localStorage.clear() })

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
const find = (words: string) => fireEvent.change(screen.getByPlaceholderText('Find in the table'), { target: { value: words } })
const lineOf = (name: string) => screen.getByText(name).closest('tr')!
const drag = (from: Element, to: Element) => { fireEvent.pointerDown(from, { button: 0 }); fireEvent.pointerMove(to); fireEvent.pointerUp(to) }

describe('a table with rows under rows looks at all of them', () => {
  it('Find brings up a row two levels down, unfolded, with what leads to it quiet and not counted', () => {
    render(table())
    expect(names()).toEqual(['north', 'south', 'pots', 'trellis'])
    find('second')
    expect(names()).toEqual(['north', 'tomato', 'second picking'])
    expect(screen.getByText('1 of 10 rows')).toBeTruthy()
    expect(lineOf('north').className).toContain('text-muted-foreground')
    expect(lineOf('second picking').className).not.toContain('text-muted-foreground')
    find('')
    expect(names()).toEqual(['north', 'south', 'pots', 'trellis'])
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
    expect(screen.getByText('2 of 10 rows')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Clear all' }))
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
    await waitFor(() => expect(document.querySelector('[data-table-bar]')?.textContent).toContain('Total 6 kg'))
    expect(document.querySelector('[data-table-bar]')!.textContent).toContain('5 cells')
  })

  it('in the chart, which takes folded rows and groups too and says what it left out', async () => {
    render(table({ groups: [{ id: '2026', label: 'This year' }, { id: '2025', label: 'Last year' }], groupOf: (one: Row) => one.year, foldGroups: true, groupStartsOpen: () => false }))
    fireEvent.click(screen.getByRole('button', { name: /^State: sort/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Chart this column' }))
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Harvest by state' })).toBeTruthy(), { timeout: 8000 })
    expect(screen.getByText('From all 6 rows shown, without 4 that total the rows under them')).toBeTruthy()
    // Stored: the second picking and the beans, both folded away.
    fireEvent.click(screen.getByRole('button', { name: 'Stored: 12 kg' }))
    await waitFor(() => expect(names()).toEqual(['north', 'tomato', 'second picking', 'trellis', 'bean']))
  })
})
