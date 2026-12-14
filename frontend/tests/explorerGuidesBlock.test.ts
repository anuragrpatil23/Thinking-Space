import { expect, it } from 'vitest'
import { guideDepthsBlock, guidedFoldersBlock, lowestShownLevelBlock, numberedFolderBlock } from '../src/services/lego_blocks/units/explorerGuidesBlock'

it('guides the level being picked from and the one above', () => {
  expect(guidedFoldersBlock('a/books/teach/reads', false)).toEqual(['a/books', 'a/books/teach'])
  expect(guidedFoldersBlock('a/books/teach/reads', true)).toEqual(['a/books/teach', 'a/books/teach/reads'])
})

it('draws none at the top of the vault', () => {
  expect(guidedFoldersBlock('a', false)).toEqual([])
  expect(guidedFoldersBlock('a', true)).toEqual(['a'])
})

it('runs a guide past everything inside its folder, and nothing else', () => {
  const guided = ['a/books', 'a/books/teach']
  expect(guideDepthsBlock(guided, 'a/books/teach/reads')).toEqual([1, 2])
  expect(guideDepthsBlock(guided, 'a/books/log')).toEqual([1])
  expect(guideDepthsBlock(guided, 'a/books')).toEqual([])
  expect(guideDepthsBlock(guided, 'a/booksmarts/x')).toEqual([])
})

it('numbers the folder someone is in, and stays on the list around a lone file', () => {
  const contents: Record<string, { count: number; hasMap: boolean }> = {
    'a/reads': { count: 20, hasMap: false },
    'a/reads/franklin': { count: 1, hasMap: false },
    'a/mapped': { count: 9, hasMap: true },
    a: { count: 3, hasMap: false },
  }
  const numbered = (picked: string | null, open = true) => numberedFolderBlock(picked, () => open, (folder) => contents[folder])
  expect(numbered('a/reads')).toBe('a/reads')
  expect(numbered('a/reads/franklin')).toBe('a/reads')
  expect(numbered('a/reads', false)).toBe('a')
  expect(numbered('a/mapped')).toBeNull()
  expect(numbered('a', false)).toBeNull()
  expect(numbered(null)).toBeNull()
})

it('finds the lowest level showing under a top folder, not the lowest on disk', () => {
  const folders: Record<string, string[]> = { a: ['books', 'deep'], 'a/books': ['reads'], 'a/deep': ['x'], 'a/deep/x': ['y'] }
  const lowest = (...open: string[]) => lowestShownLevelBlock('a', (path) => folders[path] ?? [], (path) => open.includes(path))
  expect(lowest()).toBe(0)
  expect(lowest('a')).toBe(1)
  expect(lowest('a', 'a/books')).toBe(2)
  // Left open inside a closed folder: not showing.
  expect(lowest('a', 'a/deep/x')).toBe(1)
})
