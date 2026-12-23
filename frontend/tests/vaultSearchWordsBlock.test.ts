import { expect, it } from 'vitest'
import { foldSearchTextBlock, nearestSearchWordBlock, writtenDateBlock } from '@/services/lego_blocks/units/vaultSearchWordsBlock'

it('takes accents off, however they are stored, and leaves other scripts whole', () => {
  expect([foldSearchTextBlock('Crème'), foldSearchTextBlock('Cre\u0300me')]).toEqual(['creme', 'creme'])
  expect(foldSearchTextBlock('हिन्दी 한국어')).toBe('हिन्दी 한국어')
})

it('reads a day written out, and only a day', () => {
  expect(writtenDateBlock(['march', '14', '2026'])).toEqual(['2026-03-14'])
  expect(writtenDateBlock(['rain', '3rd', 'may'])).toEqual(['rain', '05-03'])
  expect(writtenDateBlock(['march', '2026'])).toBeNull()
  expect(writtenDateBlock(['chapter', '14'])).toBeNull()
})

it('takes the nearest word, the common one of two as near, and none when all are far', () => {
  const known = new Map([['paper', 3], ['paler', 1], ['insulation', 1]])
  expect(nearestSearchWordBlock('papers', known)).toBe('paper')
  expect(nearestSearchWordBlock('paier', known)).toBe('paper')
  expect(nearestSearchWordBlock('insulaton', known)).toBe('insulation')
  expect(nearestSearchWordBlock('parrot', known)).toBeNull()
})
