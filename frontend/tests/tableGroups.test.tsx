// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DataTableBlock, type DataTableColumnBlock } from '@/kit/UIKit'
import { tableGroupChoicesBlock, tableGroupingBlock, type TableGroupColumnBlock } from '@/services/lego_blocks/units/tableGroupingBlock'

const layoutOf = vi.hoisted(() => ({ isPhone: false }))
vi.mock('@/components/lego_blocks/hooks/useTabLayoutBlock', () => ({ useTabLayoutBlock: () => ({ isPhone: layoutOf.isPhone, isDesktopApp: true }) }))
afterEach(() => { cleanup(); localStorage.clear(); layoutOf.isPhone = false })

// Made-up plants, nothing of anyone's.
interface Plant { id: string; bed: string | null; day: string; kg: number; under?: Plant[] }
const PLANTS: Plant[] = [
  { id: 'Leek', bed: 'North', day: '2026-05-02', kg: 1 },
  { id: 'Pea', bed: 'South', day: '2026-04-20', kg: 2 },
  { id: 'Kale', bed: 'North', day: '2025-04-11', kg: 4 },
  { id: 'Rue', bed: null, day: '2025-09-01', kg: 8 },
]
const COLUMNS: Array<DataTableColumnBlock<Plant>> = [
  { key: 'id', header: 'Plant' },
  { key: 'bed', header: 'Bed' },
  { key: 'day', header: 'Sown' },
  { key: 'kg', header: 'Harvest', align: 'right', formatValue: kg => `${kg} kg` },
]
const lines = () => [...document.querySelectorAll('tbody tr')].map(row => (row.hasAttribute('data-line') ? row.querySelector('td')?.textContent : `# ${row.textContent}`))
const pick = (name: string) => {
  fireEvent.click(screen.getByRole('button', { name: /^Group/ }))
  fireEvent.click(screen.getByRole('menuitem', { name }))
}

describe('what a table can be divided by', () => {
  const column = (key: string, valueOf: (row: Plant) => string | null): TableGroupColumnBlock<Plant> => ({ key, name: key, valueOf, say: value => value })
  it('is a column whose values repeat, and a day by year and month', () => {
    const columns = [column('name', row => row.id), column('bed', row => row.bed), column('day', row => row.day), column('same', () => 'x'), column('none', () => null), { ...column('several', () => null), valueOf: (row: Plant) => [row.bed ?? '', 'x'] }]
    expect(tableGroupChoicesBlock(PLANTS, columns).map(one => one.choice)).toEqual(['bed', 'day:year', 'day:month'])
    const many = Array.from({ length: 80 }, (_, at): Plant => ({ id: `p${at}`, bed: `bed ${at % 40}`, day: '', kg: 0 }))
    expect(tableGroupChoicesBlock(many, [column('bed', row => row.bed)])).toEqual([])
  })
  it('puts days from the newest, words from A and blanks last; a column that is gone divides nothing', () => {
    const columns = [column('bed', row => row.bed), column('day', row => row.day)]
    expect(tableGroupingBlock('bed', columns)!.groupsOf(PLANTS).map(group => group.label)).toEqual(['North', 'South', '(Blanks)'])
    expect(tableGroupingBlock('day:year', columns)!.groupsOf(PLANTS).map(group => group.label)).toEqual(['2026', '2025'])
    expect(tableGroupingBlock('gone', columns)).toBeNull()
  })
})

describe('Group on the bar', () => {
  it('divides by a column, with counts and the sums the columns know how to write, and remembers it', () => {
    const table = <DataTableBlock rows={PLANTS} columns={COLUMNS} rowKey={row => row.id} tools />
    render(table)
    pick('Bed')
    expect(lines()).toEqual(['# North25 kg', 'Leek', 'Kale', '# South12 kg', 'Pea', '# (Blanks)18 kg', 'Rue'])
    cleanup()
    render(table)
    expect(screen.getByRole('button', { name: 'Group: Bed' })).toBeTruthy()
    pick('None')
    expect(lines()).toEqual(['Leek', 'Pea', 'Kale', 'Rue'])
  })

  it('counts and sums what the filters leave, and folds all and unfolds all', () => {
    render(<DataTableBlock rows={PLANTS} columns={COLUMNS} rowKey={row => row.id} tools initialFilters={{ bed: ['North'] }} />)
    pick('Sown (year)')
    expect(lines()).toEqual(['# 202611 kg', 'Leek', '# 202514 kg', 'Kale'])
    pick('Fold all')
    expect(lines()).toEqual(['# 202611 kg', '# 202514 kg'])
    pick('Unfold all')
    expect(lines()).toHaveLength(4)
  })

  it('keeps what the table came with as one of the choices, and brings back the order it needs', () => {
    const told = vi.fn()
    render(<DataTableBlock rows={PLANTS} columns={COLUMNS} rowKey={row => row.id} tools groupName="Size" groups={[{ id: 'small', label: 'Small' }, { id: 'large', label: 'Large' }]} groupOf={row => (row.kg > 2 ? 'large' : 'small')} groupSorts={['kg']} foldGroups onGroupFold={told} />)
    expect(lines()).toEqual(['# Small2', 'Leek', 'Pea', '# Large2', 'Kale', 'Rue'])
    pick('Fold all')
    expect(lines()).toEqual(['# Small2', '# Large2'])
    pick('Bed')
    expect(lines()).toHaveLength(7)
    pick('Size')
    // Folded as it was left.
    expect(lines()).toEqual(['# Small2', '# Large2'])
    fireEvent.click(screen.getByRole('button', { name: 'Plant' }))
    expect(lines()).toEqual(['Kale', 'Leek', 'Pea', 'Rue'])
    pick('Size')
    expect(lines()).toHaveLength(2)
    expect(told).not.toHaveBeenCalled()
  })

  it('puts every row of a tree in its own group, and leaves out the ones that are only totals', () => {
    const beds: Plant[] = [{ id: 'Long bed', bed: null, day: '', kg: 7, under: PLANTS.slice(0, 3) }]
    render(<DataTableBlock rows={beds} columns={COLUMNS} rowKey={row => row.id} tools childrenOf={row => row.under ?? []} isTotalRow={row => Boolean(row.under)} />)
    expect(lines()).toHaveLength(4)
    pick('Bed')
    expect(lines()).toEqual(['# North25 kg', 'Leek', 'Kale', '# South12 kg', 'Pea'])
  })

  it('is in the Filter sheet on a phone', () => {
    layoutOf.isPhone = true
    const rows = Array.from({ length: 14 }, (_, at): Plant => ({ ...PLANTS[at % 3], id: `Plant ${at}` }))
    render(<DataTableBlock rows={rows} columns={COLUMNS} rowKey={row => row.id} />)
    expect(screen.queryByRole('button', { name: 'Group' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Filter' }))
    fireEvent.click(screen.getByRole('button', { name: 'Group by' }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /Bed/ }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect([...document.querySelectorAll('tbody tr:not([data-line])')].map(row => row.textContent)).toEqual([expect.stringContaining('North'), expect.stringContaining('South')])
  })
})
