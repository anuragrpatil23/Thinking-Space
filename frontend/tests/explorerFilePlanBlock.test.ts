import { expect, it } from 'vitest'
import { explorerFilePlanBlock } from '../src/components/lego_blocks/units/explorerFilePlanBlock'

const shown = (...plan: Parameters<typeof explorerFilePlanBlock>) => explorerFilePlanBlock(...plan).map(row => (
  row.kind === 'header' ? `# ${row.title}` : [row.index, row.name, row.pinned && 'pinned', row.unmapped && 'unmapped'].filter(Boolean).join(' ')
))

it('is the files as they come without a map, numbered only when asked', () => {
  expect(shown(['b.md', 'a.md'], undefined, null)).toEqual(['b.md', 'a.md'])
  expect(shown(['b.md', 'a.md'], undefined, 3)).toEqual(['3 b.md', '4 a.md'])
})

it('is the map\'s order: the map first, each section from 1, what it leaves out last', () => {
  const map = {
    sections: [
      { title: 'First', entries: [{ file: 'two.md' }, { file: 'gone.md', missing: true }, { file: 'one.md' }] },
      { title: 'Hidden', entries: [{ file: 'filtered.md' }] },
      { title: '', entries: [{ file: 'three.md' }, { file: 'two.md', duplicate: true }] },
    ],
    unmapped: ['_map.md', 'loose.md', 'filtered-too.md'],
  }
  expect(shown(['_map.md', 'one.md', 'two.md', 'three.md', 'loose.md'], map, 5)).toEqual([
    '_map.md pinned', '# First', '1 two.md', '2 one.md', '1 three.md', '# Unmapped', 'loose.md unmapped',
  ])
})
