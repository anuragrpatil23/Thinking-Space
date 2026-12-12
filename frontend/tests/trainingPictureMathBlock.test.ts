import { describe, expect, it } from 'vitest'
import {
  formatShareBlock,
  logLevelBlock,
  thinOnLogAxisBlock,
} from '../src/services/lego_blocks/units/trainingPictureMathBlock'

describe('log scales and number formats', () => {
  it('thins the crowded late points of a log step axis', () => {
    const points = Array.from({ length: 1000 }, (_, i) => [i * 100 + 100, 1] as [number, number])
    expect(thinOnLogAxisBlock(points, 100000, 50).length).toBeLessThan(60)
  })

  it('places a size on a log scale', () => {
    expect(logLevelBlock(10, 1, 100)).toBeCloseTo(0.5)
    expect(logLevelBlock(0, 1, 100)).toBe(0)
  })

  it('prints shares plainly', () => {
    expect(formatShareBlock(1)).toBe('100%')
    expect(formatShareBlock(0.37)).toBe('37%')
    expect(formatShareBlock(0.0001)).toBe('1 in 10k')
  })
})
