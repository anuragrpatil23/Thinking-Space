import { createElement } from 'react'
import { describe, expect, it } from 'vitest'
import { dataTableAskedBlock } from '@/components/lego_blocks/units/ui/dataTableAskedBlock'
import type { DataTableColumnBlock } from '@/components/lego_blocks/units/ui/dataTableTypesBlock'
import { copiedTableLineBlock, sumTableCellsBlock, tableRowsWithinBlock } from '@/services/lego_blocks/units/tableLineValuesBlock'
import { tableLinesBlock } from '@/services/lego_blocks/units/tableLinesBlock'
import { tableColumnReadBlock } from '@/services/lego_blocks/units/tableValuesBlock'

// Made-up plants: a bed says what its plants come to.
interface Plant { id: string; name: string; bed: string; kg: number; cost: number; isBed?: boolean; plants?: Plant[] }
const PLANTS: Plant[] = [
  { id: 'n', name: 'North', bed: 'a', kg: 5, cost: 7, isBed: true, plants: [{ id: 't', name: 'Tomato', bed: 'a', kg: 2, cost: 3 }, { id: 'l', name: 'Leek', bed: 'a', kg: 3, cost: 4 }] },
  { id: 'b', name: 'Basil', bed: 'b', kg: 1.5, cost: 1 },
]
const COLUMNS: Array<DataTableColumnBlock<Plant>> = [
  { key: 'name', header: 'Plant' },
  { key: 'kg', header: 'Harvest', formatValue: kg => `${kg} kg` },
  { key: 'cost', header: 'Cost' },
  { key: 'more', header: 'More', cell: plant => createElement('b', null, `see ${plant.id}`) },
]
const isTotalRow = (plant: Plant) => Boolean(plant.isBed)
const lines = tableLinesBlock({
  rows: PLANTS,
  rowKey: plant => plant.id,
  childrenOf: plant => plant.plants ?? [],
  isFlipped: () => false,
  groups: [{ id: 'a' }, { id: 'b' }],
  groupOf: plant => plant.bed,
  groupsFollowRows: false,
  foldGroups: false,
})
const table = { lines, columns: COLUMNS, readOf: new Map(COLUMNS.map(column => [column.key, tableColumnReadBlock(column, PLANTS)])), grouped: true, isTotalRow }

describe('what the lines of a table hold', () => {
  it('a row of a group that is not there stands above the first heading, not out of sight', () => {
    const own = tableLinesBlock({ rows: [{ id: '1', bed: 'a' }, { id: '2', bed: 'gone' }], rowKey: row => row.id, isFlipped: () => false, groups: [{ id: 'a' }], groupOf: row => row.bed, groupsFollowRows: false, foldGroups: false })
    expect([0, 1, 2].map((at) => { const line = own.at(at)!; return line.kind === 'row' ? line.item.row.id : `group ${line.group.id}` })).toEqual(['2', 'group a', '1'])
    expect(own.rowCount).toBe(2)
  })
  // The lines: group a, North, Tomato, Leek, group b, Basil.
  it('copies stored values, and the drawn words where nothing is stored', () => {
    expect(copiedTableLineBlock(table, 1, 0, 3)).toEqual(['North', 5, 7, 'see n'])
    expect(copiedTableLineBlock(table, 5, 1, 1)).toEqual([1.5])
  })

  it('sets what is under a row in by spaces, only where the first column is copied', () => {
    expect(copiedTableLineBlock(table, 2, 0, 1)).toEqual(['    Tomato', 2])
    expect(copiedTableLineBlock(table, 2, 1, 2)).toEqual([2, 3])
  })

  it('has nothing to copy of a group\'s own line, or past the end', () => {
    expect(copiedTableLineBlock(table, 0, 0, 3)).toBeNull()
    expect(copiedTableLineBlock(table, 99, 0, 3)).toBeNull()
  })

  it('leaves group lines and totals out of the rows for the chart', () => {
    expect([...tableRowsWithinBlock(table, { top: 0, bottom: 5 })].map(plant => plant.id)).toEqual(['t', 'l', 'b'])
  })

  it('adds up one column of numbers, without what is a total itself, and counts the cells seen', () => {
    const one = sumTableCellsBlock(table, { top: 0, bottom: 5, left: 0, right: 1 })
    expect(one).toMatchObject({ cells: 8, columns: 2, sum: { count: 3, total: 6.5 } })
    expect(one.say?.(2)).toBe('2 kg')
  })

  it('gives no sum of two columns together', () => {
    expect(sumTableCellsBlock(table, { top: 1, bottom: 3, left: 1, right: 2 }).sum).toBeNull()
  })
})

describe('what a table does where the page says nothing', () => {
  const asked = (more = {}) => dataTableAskedBlock<Plant>({ rows: PLANTS, columns: COLUMNS, rowKey: plant => plant.id, ...more })
  it('takes one default from another', () => {
    expect(asked()).toMatchObject({ headings: true, sortable: true, cells: true, layoutId: undefined, phone: 'cards', dense: false, bare: false, pinColumns: 0 })
    expect(asked({ compact: true })).toMatchObject({ headings: false, sortable: false, cells: false, layoutId: false, phone: 'table', dense: true, bare: true })
    expect(asked({ pinFirstColumn: true })).toMatchObject({ pinColumns: 1 })
  })

  it('keeps what the page does say', () => {
    expect(asked({ compact: true, headings: true, bare: false, pinFirstColumn: true, pinColumns: 3 })).toMatchObject({ headings: true, sortable: true, layoutId: undefined, bare: false, pinColumns: 3 })
  })
})
