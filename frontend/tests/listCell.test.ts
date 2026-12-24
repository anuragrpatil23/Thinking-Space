import { describe, expect, it } from 'vitest'
import { decodeListCellBlock, encodeListCellBlock } from '@/services/lego_blocks/units/listCellBlock'

const asBefore = (cell: string) => cell.split(';').map(item => item.trim()).filter(Boolean)

describe('a list in one cell of a log', () => {
  it.each([
    [['buy milk; eggs', 'bread']],
    [[';']],
    [['a', 'b;']],
    [['["a; b"]']], // an item that is such a list itself
    [['["a', 'b"]']], // items that read as such a list once they are joined
    [['["x"]', '{"y":1}', '[1]']],
    [['say "hi"; bye', 'back\\slash']],
    [[]],
  ])('comes back as it went in: %j', (items) => {
    expect(decodeListCellBlock(encodeListCellBlock(items))).toEqual(items)
  })

  it('is written as before when no item holds a semicolon', () => {
    expect(encodeListCellBlock(['a', 'b c', '["x"]'])).toBe('a; b c; ["x"]')
  })

  it.each(['', 'a', 'a; b', 'a;;b', 'a\\; b', ' a ;b; ', '["x"]', '["x","y"]', '[1; 2]', '["a"; "b"]', '["a; b"', '[["a; b"]]', '[1,"a; b"]', '{"a":"b; c"}', '"a; b"', '[note]; b'])(
    'reads a cell of today as before: %j', (cell) => { expect(decodeListCellBlock(cell)).toEqual(asBefore(cell)) })

  // The one kind of cell that reads differently now: until now it came back as `["a` and `b","c"]`.
  it('reads a cell that already is such a list as its items', () => {
    expect(decodeListCellBlock('["a; b","c"]')).toEqual(['a; b', 'c'])
  })
})
