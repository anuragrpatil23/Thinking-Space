import { describe, expect, it } from 'vitest'
import {
  averagingWalkBlock,
  bowlLossBlock,
  choosingAmongBlock,
  formatShareBlock,
  fullShareSetBlock,
  groupTableSizesBlock,
  ladderRungsBlock,
  logLevelBlock,
  logStepXBlock,
  projectArrowBlock,
  proportionalScoreBlock,
  rungsDownBlock,
  scoreSlopesBlock,
  scoresFromSharesBlock,
  shadowOnBlock,
  shareSetBlock,
  shareStripBlock,
  thinOnLogAxisBlock,
} from '../src/services/lego_blocks/units/trainingPictureMathBlock'

describe('a share as one strip', () => {
  it('cuts counted and guessed the same way, so a guess equal to the count fills its outlines exactly', () => {
    const counted = shareSetBlock([5, 6], [0.7, 0.3])
    const strip = shareStripBlock({ counted, guessed: counted, right: 6 })
    expect(strip.map(p => p.id)).toEqual([5, 6, -1])
    for (const p of strip) expect(p.guessed).toEqual(p.counted)
    expect(strip[1].right).toBe(true)
  })

  it('orders by the count, adds pieces only the guess names, and leaves the rest as one other piece', () => {
    const strip = shareStripBlock({ counted: shareSetBlock([1], [0.6], 0.4), guessed: fullShareSetBlock([0.1, 0.2, 0.7]), right: 2 })
    expect(strip.map(p => p.id)).toEqual([1, 2, 0, -1])
    expect(strip[0].guessed).toEqual([0, 0.2])
    expect(strip[1].guessed![1]).toBeCloseTo(0.9)
    expect(strip[3].counted).toEqual([0.6, 1])
  })
})

describe('log, e^score and the gap', () => {
  it('reads a share as rungs down the ladder', () => {
    expect(rungsDownBlock(1)).toBeCloseTo(0)
    expect(rungsDownBlock(Math.exp(-1.72))).toBeCloseTo(1.72)
    expect(choosingAmongBlock(1.72)).toBeCloseTo(5.58, 1)
    expect(ladderRungsBlock(2).map(r => r.share)).toEqual([1, Math.exp(-1), Math.exp(-2)])
  })

  it('recovers scores from shares up to one shift: the gaps are the log of the share ratios', () => {
    const scores = scoresFromSharesBlock([0.7, 0.26, 0.03, 0.01])
    expect(scores[0]).toBe(2)
    expect(scores[0] - scores[1]).toBeCloseTo(Math.log(0.7 / 0.26))
  })

  it('puts the bowl lowest at the count, and the proportional score at an end', () => {
    const c = 3 / 7
    expect(bowlLossBlock(c, c)).toBeLessThan(bowlLossBlock(c, c - 0.05))
    expect(bowlLossBlock(c, c)).toBeLessThan(bowlLossBlock(c, c + 0.05))
    expect(proportionalScoreBlock(c, 0)).toBeGreaterThan(proportionalScoreBlock(c, c))
  })

  it('slopes at the scores are share − 1 on the right piece and share on the others', () => {
    expect(scoreSlopesBlock([0.75, 0.25], 1)).toEqual([0.75, -0.75])
  })
})

describe('averages, arrows and the curve axis', () => {
  it('adds the small arrows head to tail, and divides by how many there are', () => {
    const walk = averagingWalkBlock([1, -1, 2, 2], 2)
    expect(walk.total).toBe(4)
    expect(walk.average).toBe(1)
    expect(walk.sums[walk.sums.length - 1]).toBe(4)
    expect(walk.at[walk.at.length - 1]).toBe(4)
  })

  it('drops one arrow onto another, and turns points without changing their length', () => {
    expect(shadowOnBlock([3, 4, 0], [1, 0, 0]).length).toBe(3)
    const p = projectArrowBlock([1, 2, 3], 0.7, -0.3)
    expect(Math.hypot(...p)).toBeCloseTo(Math.hypot(1, 2, 3))
  })

  it('puts steps on a log axis and thins the crowded late points', () => {
    expect(logStepXBlock(0, 999)).toBe(0)
    expect(logStepXBlock(999, 999)).toBe(1)
    const points = Array.from({ length: 1000 }, (_, i) => [i * 100 + 100, 1] as [number, number])
    expect(thinOnLogAxisBlock(points, 100000, 50).length).toBeLessThan(60)
  })

  it('groups table sizes as a root sum of squares, and places a size on a log scale', () => {
    const groups = groupTableSizesBlock([
      { table: 'a.1', slope_size: 3, change_size: 0, weight_size: 1 },
      { table: 'a.2', slope_size: 4, change_size: null, weight_size: 1 },
    ], t => t.split('.')[0])
    expect(groups[0].slope).toBe(5)
    expect(logLevelBlock(10, 1, 100)).toBeCloseTo(0.5)
    expect(logLevelBlock(0, 1, 100)).toBe(0)
  })

  it('prints shares plainly', () => {
    expect(formatShareBlock(1)).toBe('100%')
    expect(formatShareBlock(0.37)).toBe('37%')
    expect(formatShareBlock(0.0001)).toBe('1 in 10k')
  })
})
