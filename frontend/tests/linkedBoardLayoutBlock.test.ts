import { describe, expect, it } from 'vitest'
import { layoutLinkedBoardBlock } from '@/services/lego_blocks/units/linkedBoardLayoutBlock'

const items: Array<[string, string, string]> = [
  ['dune', '2026-06-14', ''], ['the-dispossessed', '2026-06-28', 'dune'], ['thinking-in-systems', '2026-08-09', ''],
  ['the-power-broker', '', 'seeing-like-a-state'], ['seeing-like-a-state', '', 'thinking-in-systems'], ['piranesi', '2026-11-02', 'the-dispossessed'],
  ['the-making-of-the-atomic-bomb', '', ''], ['a-pattern-language', '', 'seeing-like-a-state'], ['working', '2026-12-01', 'the-power-broker'],
  ['the-idea-factory', '', 'the-making-of-the-atomic-bomb'], ['middlemarch', '2025-11-20', ''],
]

describe('linked board layout', () => {
  it('places a child that is dated before its parent, and ends', () => {
    const nodes = items.map(([id, finished, parent]) => ({ id, day: finished || `2026-05-0${1 + (id.length % 8)}`, parents: parent ? [parent] : [] }))
    const layout = layoutLinkedBoardBlock(nodes)
    expect(layout.boxes).toHaveLength(11)
    expect(new Set(layout.boxes.map(box => `${box.col}/${box.row}`)).size).toBe(11)
    // A child dated before its parent still sits below it.
    const at = new Map(layout.boxes.map(box => [box.id, box]))
    for (const node of nodes) for (const parent of node.parents) expect(at.get(node.id)!.y, `${node.id} under ${parent}`).toBeGreaterThan(at.get(parent)!.y)
    // ...which means a day can come round twice down the left. Whatever draws the days must not key them by the day alone.
    const days = layout.days.map(mark => mark.day)
    expect(new Set(days).size).toBeLessThan(days.length)
  })

  it('ignores a link that would close a loop, and a parent it does not know', () => {
    const layout = layoutLinkedBoardBlock([
      { id: 'a', day: '2026-01-01', parents: ['c', 'ghost'] },
      { id: 'b', day: '2026-01-02', parents: ['a'] },
      { id: 'c', day: '2026-01-03', parents: ['b'] },
    ])
    expect(layout.boxes.map(box => box.id).sort()).toEqual(['a', 'b', 'c'])
    expect(layout.links).toHaveLength(2)
  })
})
