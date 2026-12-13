import { expect, it } from 'vitest'
import { guideDepthsBlock, guidedFoldersBlock } from '../src/services/lego_blocks/units/explorerGuidesBlock'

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
