import { describe, expect, it } from 'vitest'
import { textGrowthBlock } from '@/services/lego_blocks/units/systemTextSizeBlock'

describe('textGrowthBlock', () => {
  it('changes nothing at the usual size', () => {
    expect(textGrowthBlock(17)).toEqual({ size: 'usual', read: 1, text: 1, small: 1, title: 1 })
  })
  it('lets what is read follow the system all the way', () => {
    expect(textGrowthBlock(23).read).toBeCloseTo(23 / 17, 2)
    expect(textGrowthBlock(53).read).toBeCloseTo(53 / 17, 2)
  })
  it('stops the pages, the controls and the titles at their own limits', () => {
    expect(textGrowthBlock(53)).toMatchObject({ size: 'largest', text: 1.7, small: 1.35, title: 1.35 })
  })
  it('shrinks only what is read', () => {
    expect(textGrowthBlock(14)).toMatchObject({ size: 'small', text: 1, small: 1, title: 1 })
    expect(textGrowthBlock(14).read).toBeLessThan(1)
  })
  it('rows change shape from the first accessibility size on', () => {
    expect([19, 21, 23, 28, 33].map(size => textGrowthBlock(size).size)).toEqual(['large', 'large', 'large', 'largest', 'largest'])
  })
})
