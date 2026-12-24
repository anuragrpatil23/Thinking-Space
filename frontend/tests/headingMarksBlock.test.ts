import { expect, it } from 'vitest'
import { headingAtRatioBlock, headingMarksOfTextBlock } from '../src/services/lego_blocks/units/headingMarksBlock'

const marks = headingMarksOfTextBlock('# One\ntext\n## Two  \n#not one\n### Three')

it('finds each heading and how far down it stands', () => {
  expect(marks).toEqual([
    { level: 1, ratio: 0, text: 'One' },
    { level: 2, ratio: 0.5, text: 'Two' },
    { level: 3, ratio: 1, text: 'Three' },
  ])
  expect(headingMarksOfTextBlock('')).toEqual([])
})

it('says which heading is being read', () => {
  expect([-0.1, 0, 0.4, 0.5, 2].map((ratio) => headingAtRatioBlock(marks, ratio))).toEqual([-1, 0, 0, 1, 2])
  expect(headingAtRatioBlock([], 0.5)).toBe(-1)
})
