import 'fake-indexeddb/auto'
import { expect, it } from 'vitest'
import { getVaultIndexPaths, getVaultIndexRecordsByPaths, replaceVaultAssetIndex, replaceVaultFileIndex } from '@/services/lego_blocks/integrations/dbBlock'
import { listMarkBlock } from '@/services/lego_blocks/units/contentHashBlock'

const paths = Array.from({ length: 30_000 }, (_, n) => `garden/row ${n % 97}/bed-${n}.md`)

it('is the same for the same texts in any order, and another for one that came, went or changed', () => {
  const mark = listMarkBlock(paths)
  expect(mark.length).toBeLessThan(24)
  expect(listMarkBlock([...paths].reverse())).toBe(mark)
  const others = new Set([mark])
  for (let n = 0; n < 20; n++) {
    others.add(listMarkBlock(paths.filter((_, at) => at !== n * 7)))
    others.add(listMarkBlock(paths.map((path, at) => (at === n * 11 ? `garden/${n}` : path))))
  }
  expect(others.size).toBe(41)
  // Two that swap an end are two other texts
  expect(listMarkBlock(['a1', 'b2'])).not.toBe(listMarkBlock(['a2', 'b1']))
})

it('no two of 30,000 paths add the same', () => {
  expect(new Set(paths.map(path => listMarkBlock([path]))).size).toBe(paths.length)
})

it('the index gives every path, and the records of those asked for', async () => {
  const [note, picture] = [{ path: 'a.md', mtime: 1, size: 2 }, { path: 'b.png', mtime: 3, size: 4 }]
  await replaceVaultFileIndex([note])
  await replaceVaultAssetIndex([picture])
  expect(await getVaultIndexPaths()).toEqual(['a.md', 'b.png'])
  expect(await getVaultIndexRecordsByPaths(['b.png', 'not there.md', 'a.md'])).toEqual([note, picture])
})
