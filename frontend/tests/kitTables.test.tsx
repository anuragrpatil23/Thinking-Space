// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { DataTableBlock, NumberGridBlock, StatCellBlock, StatStripBlock, SummaryPanelBlock, TabPictureBlock, TableNameCellBlock, type DataTableColumnBlock } from '@/kit/UIKit'
import { markdownTableComponentsBlock } from '@/kit/DocumentKit'
import { evenColumnChoicesBlock } from '@/services/lego_blocks/units/evenColumnsBlock'

vi.mock('@/components/lego_blocks/hooks/useTabLayoutBlock', () => ({ useTabLayoutBlock: () => ({ isPhone: false, isDesktopApp: true }) }))

afterEach(() => { cleanup(); localStorage.clear() })

interface GapRow { id: string; year: string; cost: number; kids?: GapRow[] }
const ROWS: GapRow[] = [
  { id: 'theme', year: '2026', cost: 5, kids: [{ id: 'child-b', year: '2025', cost: 1 }, { id: 'child-a', year: '2026', cost: 9 }] },
  { id: 'plain', year: '2026', cost: 7 },
  { id: 'old', year: '2025', cost: 3 },
]
const COLUMNS: Array<DataTableColumnBlock<GapRow>> = [
  { key: 'id', header: 'Gap', cell: (row, place) => <TableNameCellBlock place={place} name={row.id} /> },
  { key: 'year', header: 'Year' },
  { key: 'cost', header: 'Cost', align: 'right', sortFirst: 'desc' },
]
const names = () => [...document.querySelectorAll('tbody tr')].map(row => row.querySelector('td')?.textContent)

describe('DataTableBlock: groups that fold', () => {
  const groups = [{ id: '2026', label: '2026', count: '2 gaps', totals: { cost: '$12' } }, { id: '2025', label: '2025', totals: { cost: '$3' } }]
  const table = (extra = {}) => (
    <DataTableBlock rows={ROWS} columns={COLUMNS} rowKey={row => row.id} groups={groups} groupOf={row => row.year} foldGroups groupStartsOpen={id => id === '2026'} {...extra} />
  )

  it('starts folded where told, shows totals under their column, and unfolds on a click', () => {
    render(table())
    expect(screen.queryByText('old')).toBeNull()
    const line = screen.getByText('2025').closest('tr')!
    expect(line.getAttribute('aria-expanded')).toBe('false')
    // The label runs up to the first total, so the total sits under Cost.
    expect(within(line).getAllByRole('cell')).toHaveLength(2)
    expect(line.querySelector('td')!.colSpan).toBe(2)
    expect(line.textContent).toContain('$3')
    fireEvent.click(line)
    expect(screen.getByText('old')).toBeTruthy()
    fireEvent.click(screen.getByText('2 gaps'))
    expect(screen.queryByText('plain')).toBeNull()
  })

  it('becomes one flat list when sorted by a column the groups do not go by', () => {
    render(table({ groupSorts: ['year'] }))
    fireEvent.click(screen.getByRole('button', { name: 'Cost' }))
    expect(names()).toEqual(['plain', 'theme', 'old'])
    fireEvent.click(screen.getByRole('button', { name: 'Year' }))
    // Sorted by year ascending, the groups follow the rows.
    expect(names()).toEqual(['2025', '20262 gaps', 'theme', 'plain'].map(text => (text === '2025' ? '20251' : text)))
  })
})

describe('DataTableBlock: a column that says only how its figure is written', () => {
  const bills = [{ id: 'a', what: 'Tiles', day: '2026-12-03', owed: 2250.5, rooms: ['Bath', 'Hall'] }, { id: 'b', what: 'Paint', day: null, owed: null, rooms: [] }]
  const columns: Array<DataTableColumnBlock<(typeof bills)[number]>> = [
    { key: 'what', header: 'What' },
    { key: 'day', header: 'Day' },
    { key: 'owed', header: 'Owed', align: 'right', formatValue: value => `€${value.toFixed(2)}`, blank: 'No price yet' },
    { key: 'half', header: 'Half', align: 'right', value: row => row.owed && row.owed / 2, formatValue: value => `€${value.toFixed(2)}` },
    { key: 'rooms', header: 'Rooms' },
  ]
  it('writes it so in the cell, and a day as a day, not as they are stored', () => {
    render(<DataTableBlock rows={bills} columns={columns} rowKey={row => row.id} />)
    const [tiles, paint] = [...document.querySelectorAll('tbody tr')].map(row => [...row.querySelectorAll('td')].map(cell => cell.textContent))
    expect(tiles.slice(2)).toEqual(['€2250.50', '€1125.25', 'Bath, Hall'])
    expect(tiles[1]).toMatch(/Dec/)
    expect(tiles[1]).not.toContain('2026-12')
    expect(paint.slice(0, 5)).toEqual(['Paint', '—', 'No price yet', '—', '—'])
  })
})

describe('TabPictureBlock with a size', () => {
  it('is no `block`: a phone card sets those in a line, where it would lose its size', () => {
    const { container } = render(<TabPictureBlock tab="plants" path="personal-tabs/plants/a.jpg" title="Fern" size={44} />)
    expect((container.firstElementChild as HTMLElement).classList).not.toContain('block')
  })
})

describe('DataTableBlock: rows under rows', () => {
  it('sorts what is under a row too, and keeps it with its row', () => {
    render(<DataTableBlock rows={ROWS} columns={COLUMNS} rowKey={row => row.id} childrenOf={row => row.kids ?? []} />)
    fireEvent.click(screen.getByRole('button', { name: 'Cost' }))
    expect(names()).toEqual(['plain', 'theme', 'child-a', 'child-b', 'old'])
  })

  it('folds a row on a click in place of opening it', () => {
    const open = vi.fn()
    render(<DataTableBlock rows={ROWS} columns={COLUMNS} rowKey={row => row.id} childrenOf={(row, isOpen) => (isOpen ? row.kids ?? [] : [])} rowFolds={row => Boolean(row.kids)} onRowClick={open} />)
    expect(names()).toEqual(['theme', 'plain', 'old'])
    fireEvent.click(screen.getByText('theme'))
    expect(names()).toEqual(['theme', 'child-b', 'child-a', 'plain', 'old'])
    expect(open).not.toHaveBeenCalled()
    fireEvent.click(screen.getByText('plain'))
    expect(open).toHaveBeenCalledWith(ROWS[1])
  })
})

describe('DataTableBlock: the rest', () => {
  it('limits the rows behind a "Show more"', () => {
    render(<DataTableBlock rows={ROWS} columns={COLUMNS} rowKey={row => row.id} limit={1} />)
    expect(screen.queryByText('old')).toBeNull()
    fireEvent.click(screen.getByText('Show 2 more'))
    expect(screen.getByText('old')).toBeTruthy()
  })

  it('runs a cell across others, notes a row, and does a cell its own click', () => {
    const onCell = vi.fn()
    const onRow = vi.fn()
    render(
      <DataTableBlock
        rows={ROWS}
        rowKey={row => row.id}
        onRowClick={onRow}
        sortable={false}
        rowNote={row => (row.id === 'old' ? 'Redid an earlier one' : null)}
        columns={[COLUMNS[0], { key: 'year', header: 'Year', span: row => (row.id === 'old' ? 2 : 1), onCellClick: row => (row.id === 'plain' ? onCell : undefined) }, COLUMNS[2]]}
      />,
    )
    expect(screen.queryByRole('button', { name: 'Cost' })).toBeNull()
    expect(screen.getByText('old').closest('tr')!.querySelectorAll('td')).toHaveLength(2)
    expect(screen.getByText('Redid an earlier one').closest('td')!.colSpan).toBe(3)
    fireEvent.click(screen.getByText('plain').closest('tr')!.querySelectorAll('td')[1])
    expect(onCell).toHaveBeenCalledTimes(1)
    expect(onRow).not.toHaveBeenCalled()
  })

  it('pins its left columns, each on its row\'s own solid colour', () => {
    render(<DataTableBlock rows={ROWS} columns={COLUMNS} rowKey={row => row.id} pinColumns={2} maxHeight={200} rowTone={row => (row.id === 'old' ? 'info' : null)} />)
    const cells = screen.getByText('plain').closest('tr')!.querySelectorAll('td')
    expect([...cells].map(cell => cell.className.includes('sticky'))).toEqual([true, true, false])
    expect(cells[0].className).toContain('bg-inherit')
    expect(screen.getByText('old').closest('tr')!.className).toContain('color-mix')
    expect(screen.getByText('Cost').closest('th')!.className).toContain('sticky top-0')
  })
})

describe('a column whose key holds "|" (a cross table: "May|amount")', () => {
  const months = Array.from({ length: 14 }, (_, at) => ({ id: `row ${at}`, 'May|amount': `may ${at}`, May: 'other' }))
  const columns = [{ key: 'id', header: 'Name' }, { key: 'May|amount', header: 'Amount' }]

  it('is drawn, and found by its words', () => {
    render(<DataTableBlock rows={months} columns={columns} rowKey={row => row.id} />)
    expect(screen.getByText('Amount')).toBeTruthy()
    expect(screen.getByText('may 13')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /find/i }))
    fireEvent.change(document.querySelector('.ltm-table-find')!, { target: { value: 'may 13' } })
    expect(names()).toEqual(['row 13'])
  })

  it('does not draw the cells again when the page makes the same list of columns anew', () => {
    const cell = vi.fn((row: (typeof months)[number]) => row.id)
    const steady = [{ key: 'id', header: 'Name', cell }, columns[1]]
    const table = () => <DataTableBlock rows={[...months]} columns={steady} rowKey={rowKey} />
    const rowKey = (row: (typeof months)[number]) => row.id
    const { rerender } = render(table())
    const drawn = cell.mock.calls.length
    rerender(table())
    expect(cell.mock.calls.length).toBe(drawn)
  })
})

describe('NumberGridBlock', () => {
  it('joins headings, dashes what is missing, and sets a line under its row', () => {
    const pick = vi.fn()
    render(
      <NumberGridBlock
        corner="Measure"
        columns={[{ key: 'a', label: 'share', over: ['Model A'] }, { key: 'b', label: 'count', over: ['Model A'] }, { key: 'c', label: 'share', over: ['Model B'], onPick: pick }]}
        rows={[
          { key: 'h', label: 'Business', kind: 'heading' },
          { key: 'r', label: 'Revenue', cells: ['$1B', null, { value: '$2B', title: 'estimate' }], strong: true },
          { key: 'u', label: 'Expected', kind: 'under', cells: ['$3B', null, null] },
        ]}
      />,
    )
    expect((screen.getByText('Model A').closest('th') as HTMLTableCellElement).colSpan).toBe(2)
    expect(screen.getByText('Revenue').closest('tr')!.textContent).toBe('Revenue$1B–$2B')
    expect(screen.getByText('Expected').closest('tr')!.className).not.toContain('border-t')
    fireEvent.click(screen.getByTitle('estimate'))
    expect(pick).toHaveBeenCalled()
  })

  it('has no heading row when nothing is written in it', () => {
    render(<NumberGridBlock columns={[{ key: 'v', label: null }]} rows={[{ key: 'r', label: 'Price', cells: ['$4'] }]} />)
    expect(document.querySelector('thead')).toBeNull()
  })
})

describe('SummaryPanelBlock across', () => {
  const figures = (count: number) => Array.from({ length: count }, (_, at) => ({ label: `Bed ${at}`, value: `${at} lb` }))
  const grid = () => screen.getByText('Bed 0').closest<HTMLElement>('.grid')!
  const columns = () => grid().style.gridTemplateColumns

  it('puts eight figures in two lines of four, and leaves an empty one out', () => {
    render(<SummaryPanelBlock across label="Picked" note="This year" rows={[...figures(8), { label: 'Fertiliser', value: '' }]} />)
    expect(grid().children).toHaveLength(8)
    expect(columns()).toBe('repeat(4, minmax(0, 1fr))')
    expect(screen.queryByText('Fertiliser')).toBeNull()
    expect(screen.getByText('This year')).toBeTruthy()
  })

  it('has its own figure first, and up to seven on one line', () => {
    render(<SummaryPanelBlock across label="Picked" value="50 lb" rows={figures(6)} />)
    expect(grid().firstElementChild!.textContent).toBe('Picked50 lb')
    expect(columns()).toBe('repeat(7, minmax(0, 1fr))')
  })

  it('stands even at every width: no cell is left alone on the last line', () => {
    expect(evenColumnChoicesBlock(6)).toEqual([6, 3, 2, 1])
    expect(evenColumnChoicesBlock(7)).toEqual([7, 4, 2, 1])
    expect(evenColumnChoicesBlock(8)).toEqual([4, 3, 2, 1])
    expect(evenColumnChoicesBlock(13)).toEqual([7, 5, 2, 1])
    expect(evenColumnChoicesBlock(0)).toEqual([1])
  })
})

describe('figures in a strip, and tables written in a note', () => {
  it('draws each part with its number, words and line under', () => {
    render(<StatStripBlock footer="Could not read"><StatCellBlock label="S&P 500" value="4%" beside="below its high" sub="close Dec 10" tone="down" /></StatStripBlock>)
    expect(screen.getByText('4%').className).toContain('text-destructive')
    expect(screen.getByText('Could not read')).toBeTruthy()
  })

  it('gives a markdown table the kit\'s look and keeps its alignment', () => {
    render(<ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownTableComponentsBlock({ look: 'panel' })}>{'| A | B |\n|---|--:|\n| x | 2 |'}</ReactMarkdown>)
    expect(screen.getByText('A').className).toContain('font-semibold')
    expect((screen.getByText('2') as HTMLTableCellElement).style.textAlign).toBe('right')
    expect(document.querySelector('table')!.parentElement!.className).toContain('shadow-hairline')
  })
})

describe('DataTableBlock: long tables', () => {
  interface Txn { id: string; amount: number }
  const many: Txn[] = Array.from({ length: 20_000 }, (_, i) => ({ id: `t${String(i).padStart(5, '0')}`, amount: (i * 7919) % 20_000 }))
  const columns: Array<DataTableColumnBlock<Txn>> = [
    { key: 'id', header: 'Id' },
    { key: 'amount', header: 'Amount', align: 'right', sortFirst: 'desc' },
  ]
  const drawnRows = () => [...document.querySelectorAll('tbody tr')].filter(row => !(row as HTMLElement).dataset.standIn)

  it('draws only the rows near the screen, with stand-ins holding the height', () => {
    render(<DataTableBlock rows={many} columns={columns} rowKey={row => row.id} maxHeight={600} />)
    expect(drawnRows().length).toBeGreaterThan(0)
    expect(drawnRows().length).toBeLessThan(200)
    expect(document.querySelector('[data-stand-in="below"]')).not.toBeNull()
    expect(names()[0]).toBe('t00000')
  })

  it('sorts all of them, not only those drawn', () => {
    render(<DataTableBlock rows={many} columns={columns} rowKey={row => row.id} maxHeight={600} />)
    fireEvent.click(screen.getByRole('button', { name: 'Amount' }))
    const top = drawnRows()[0].querySelectorAll('td')
    expect(top[1].textContent).toBe('19999')
    expect(top[1].className).toContain('tabular-nums')
  })

  it('leaves a short table whole', () => {
    render(<DataTableBlock rows={many.slice(0, 100)} columns={columns} rowKey={row => row.id} />)
    expect(drawnRows().length).toBe(100)
    expect(document.querySelector('[data-stand-in]')).toBeNull()
  })
})
