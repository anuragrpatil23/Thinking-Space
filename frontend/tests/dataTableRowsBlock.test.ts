import { describe, expect, it } from 'vitest'
import {
  compareTableValuesBlock,
  headerSpansBlock,
  nextTableSortBlock,
  pinnedColumnLeftsBlock,
  sortTableRowsBlock,
  startsColumnBlock,
  tableTreeRowsBlock,
} from '@/services/lego_blocks/units/dataTableRowsBlock'

describe('table sorting', () => {
  it('puts empty values last both ways', () => {
    const rows = [{ n: 2 }, { n: null }, { n: 10 }]
    expect(sortTableRowsBlock(rows, row => row.n, 'asc').map(row => row.n)).toEqual([2, 10, null])
    expect(sortTableRowsBlock(rows, row => row.n, 'desc').map(row => row.n)).toEqual([10, 2, null])
  })

  it('keeps ties in the order they came, and reads numbers inside words', () => {
    const rows = [{ id: 'a', v: 1 }, { id: 'b', v: 1 }]
    expect(sortTableRowsBlock(rows, row => row.v, 'desc').map(row => row.id)).toEqual(['a', 'b'])
    expect(compareTableValuesBlock('Exp 2', 'Exp 10')).toBeLessThan(0)
  })

  it('goes one way, the other, then back to the given order', () => {
    const first = nextTableSortBlock(null, 'written', 'desc')
    expect(first).toEqual({ key: 'written', direction: 'desc' })
    const second = nextTableSortBlock(first, 'written', 'desc')
    expect(second).toEqual({ key: 'written', direction: 'asc' })
    expect(nextTableSortBlock(second, 'written', 'desc')).toBeNull()
    expect(nextTableSortBlock(second, 'price')).toEqual({ key: 'price', direction: 'asc' })
  })
})

describe('rows under rows', () => {
  const kids: Record<string, string[]> = { theme: ['a', 'b'], a: ['a1'] }
  const childrenOf = (row: string) => kids[row] ?? []

  it('puts each row right after its parent, with its depth', () => {
    const rows = tableTreeRowsBlock(['theme', 'other'], { rowKey: row => row, childrenOf })
    expect(rows.map(row => [row.row, row.depth])).toEqual([['theme', 0], ['a', 1], ['a1', 2], ['b', 1], ['other', 0]])
  })

  it('tells childrenOf whether the row is unfolded', () => {
    const under = (row: string, open: boolean) => (row === 'sub' ? ['stage', ...(open ? ['result'] : [])] : [])
    const at = (open: boolean) => tableTreeRowsBlock(['sub'], { rowKey: row => row, childrenOf: under, folds: row => row === 'sub', isOpen: () => open }).map(row => row.row)
    expect(at(false)).toEqual(['sub', 'stage'])
    expect(at(true)).toEqual(['sub', 'stage', 'result'])
  })

  it('stops at a row that sits under itself', () => {
    expect(tableTreeRowsBlock(['loop'], { rowKey: row => row, childrenOf: row => [row] }).length).toBeLessThan(12)
  })
})

describe('columns', () => {
  it('pins as many left columns as leave half the width, and always the first', () => {
    expect(pinnedColumnLeftsBlock([100, 100, 200], 600)).toEqual([0, 100])
    expect(pinnedColumnLeftsBlock([500, 100], 600)).toEqual([0])
    expect(pinnedColumnLeftsBlock([], 600)).toEqual([])
    // The person's own choice may take more
    expect(pinnedColumnLeftsBlock([200, 200, 100], 600, true)).toEqual([0, 200])
  })

  it('joins header cells only under the same heading', () => {
    const paths = [['A', 'x'], ['A', 'y'], ['B', 'y'], ['B', 'z']]
    expect(headerSpansBlock(paths, 0).map(cell => [cell.at, cell.span])).toEqual([[0, 2], [2, 2]])
    expect(headerSpansBlock(paths, 1).map(cell => cell.span)).toEqual([1, 1, 1, 1])
    expect(paths.map((_, at) => startsColumnBlock(paths, at))).toEqual([false, false, true, false])
  })
})
