import { describe, expect, it } from 'vitest'
import { sameDataBlock } from '@/services/lego_blocks/units/sameDataBlock'

const answer = () => ({ rows: [{ id: 1, tags: new Set(['a', 'b']), at: new Date(5) }], names: new Map([['A', { full: 'Alder' }]]), none: undefined })

describe('sameDataBlock', () => {
  it('says two answers with the same in them are the same', () => {
    expect(sameDataBlock(answer(), answer())).toBe(true)
    expect(sameDataBlock([NaN, null], [NaN, null])).toBe(true)
  })

  it('sees any difference, also inside a map, a set, a day or the order', () => {
    const changes: Array<(it: ReturnType<typeof answer>) => void> = [
      it => { it.names.get('A')!.full = 'Ash' },
      it => { it.names.set('B', { full: 'Birch' }) },
      it => { it.rows[0].tags = new Set(['b', 'a']) },
      it => { it.rows[0].at = new Date(6) },
      it => { it.rows.push(it.rows[0]) },
      it => { delete (it as { none?: undefined }).none },
    ]
    for (const change of changes) {
      const other = answer()
      change(other)
      expect(sameDataBlock(answer(), other)).toBe(false)
    }
    expect(sameDataBlock({}, [])).toBe(false)
    expect(sameDataBlock({ draw: () => 1 }, { draw: () => 1 })).toBe(false)
  })

  it('ends on a thing that leads back to itself', () => {
    const tree = (name: string) => { const top: { children: unknown[] } = { children: [] }; top.children = Array.from({ length: 30 }, () => ({ name, parent: top })); return top }
    expect(sameDataBlock(tree('a'), tree('a'))).toBe(true)
    expect(sameDataBlock(tree('a'), tree('b'))).toBe(false)
  })
})
