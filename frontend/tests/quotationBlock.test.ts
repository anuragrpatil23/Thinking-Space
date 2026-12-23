import { expect, it } from 'vitest'
import { findQuotationBlock } from '@/services/lego_blocks/units/quotationBlock'

const TEXT = 'She said:\n“It’s  always the RAIN that\nkeeps me up.” İstanbul was dry.'

it('gives the text\'s own words, whatever the marks, capitals and spaces', () => {
  const found = findQuotationBlock(TEXT, '"it\'s always the rain that keeps me up."')
  expect(found?.text).toBe('It’s  always the RAIN that\nkeeps me up.')
  expect(TEXT.slice(found!.start, found!.end)).toBe(found!.text)
})

it('stays in place after letters that are longer when small', () => {
  expect(findQuotationBlock(`İİİ ${TEXT}`, 'was dry.')?.text).toBe('was dry.')
})

it('takes no near match, no part of a word and nothing too short', () => {
  for (const wrong of ['It’s never the rain', 'always the rai', 'lways the rain', 'the rain, that keeps', 'dry.', '', '""']) expect(findQuotationBlock(TEXT, wrong)).toBeNull()
})
