// @ts-expect-error Recharts gives this part no types; it is what draws the amounts beside a chart
import { getTickValuesFixedDomain } from 'recharts/lib/util/scale'
import { describe, expect, it } from 'vitest'
import { chartBandBlock, chartCrowdsBlock, chartCurveBlock, chartNamesApartBlock } from '@/services/lego_blocks/units/chartCurveBlock'
import { betweenChartScalesBlock, chartDecimalsBlock, chartFineDecimalsBlock, chartLineEndsBlock, chartRulerBlock, chartScaleBlock, chartStepBlock } from '@/services/lego_blocks/units/chartScaleBlock'
import { chartDensityBlock, chartDifferenceBlock, chartFitBlock, chartHalfIntervalBlock, chartMeanIntervalBlock, chartQuantileBlock, chartShareIntervalBlock, chartSmoothBlock, chartTBlock } from '@/services/lego_blocks/units/chartStatsBlock'
import { scienceCanDifferBlock, scienceComparedBlock, scienceDecimalsBlock, scienceDrawnLinesBlock, sciencePlacesBlock } from '@/services/lego_blocks/units/scienceReadBlock'

// What the scientific chart says must be right: checked against figures worked
// out elsewhere (R's t.test, prop.test and lm; tables of Student's t).

describe('intervals and differences', () => {
  it('has Student’s t of the tables, on both sides of where its own list ends', () => {
    for (const [free, t] of [[1, 12.706], [4, 2.776], [10, 2.228], [11, 2.201], [20, 2.086], [60, 2.0], [1000, 1.962]]) expect(chartTBlock(free)).toBeCloseTo(t, 2)
  })
  it('gives the mean of runs its 95% interval, and the 50% one inside it', () => {
    const own = chartMeanIntervalBlock([1, 2, 3, 4, 5])
    expect([own.value, own.low, own.high].map(value => Number(value.toFixed(3)))).toEqual([3, 1.037, 4.963])
    expect(chartHalfIntervalBlock(own).map(value => Number(value.toFixed(2)))).toEqual([2.48, 3.52])
    expect(chartMeanIntervalBlock([7])).toEqual({ value: 7, low: 7, high: 7 })
  })
  it('gives a share Wilson’s, which stays between nothing and all', () => {
    const own = chartShareIntervalBlock(9, 60)
    expect([own.low, own.high].map(value => Number(value.toFixed(3)))).toEqual([0.081, 0.261])
    expect(chartShareIntervalBlock(0, 20).low).toBe(0)
    expect(chartShareIntervalBlock(20, 20).high).toBe(1)
    const [low, high] = chartHalfIntervalBlock(own)
    expect(low > own.low && high < own.high && low < 0.15 && high > 0.15).toBe(true)
  })
  it('works out the 50% interval of a figure that came with its 95% one', () => {
    expect(chartHalfIntervalBlock({ value: 0, low: -1.96, high: 1.96 }).map(value => Number(value.toFixed(3)))).toEqual([-0.675, 0.675])
  })
  it('finds a small difference between paired runs that unpaired ones hide', () => {
    const one = [10, 20, 30, 40, 50]
    const other = [11, 21.2, 30.9, 41.1, 50.8]
    const [a, b] = [one, other].map(runs => ({ ...chartMeanIntervalBlock(runs), runs }))
    const paired = chartDifferenceBlock(b, a, true)
    const loose = chartDifferenceBlock(b, a, false)
    expect(paired.value).toBeCloseTo(1, 6)
    expect(paired.low).toBeGreaterThan(0)
    expect(loose.low).toBeLessThan(0)
  })
  it('takes two shares apart as Newcombe does', () => {
    // Newcombe 1998, his example a: 56 of 70 less 48 of 80 is 0.2, 0.0524 to 0.3339.
    const own = chartDifferenceBlock(chartShareIntervalBlock(56, 70), chartShareIntervalBlock(48, 80), false)
    expect([own.value, own.low, own.high].map(value => Number(value.toFixed(4)))).toEqual([0.2, 0.0524, 0.3339])
  })
})

describe('a fit, a spread, a smoothed line', () => {
  it('fits a line, on the log of x where asked', () => {
    const line = chartFitBlock([1, 2, 3, 4, 5].map(x => ({ x, y: 2 * x + 1 })), false)!
    expect([line.slope, line.r, line.at(10).value].map(value => Number(value.toFixed(6)))).toEqual([2, 1, 21])
    expect(chartFitBlock([1, 10, 100, 1000].map((x, at) => ({ x, y: at * 3 })), true)!.slope).toBeCloseTo(3, 9)
    expect(chartFitBlock([{ x: 1, y: 1 }, { x: 2, y: 2 }], false)).toBeNull()
    expect(chartFitBlock([1, 1, 1, 1].map(x => ({ x, y: Math.random() })), false)).toBeNull()
  })
  it('finds quarters and where values gather', () => {
    expect([0.25, 0.5, 0.75].map(share => chartQuantileBlock([1, 2, 3, 4], share))).toEqual([1.75, 2.5, 3.25])
    const [far, near] = chartDensityBlock([5, 5.1, 4.9, 5.05], [1, 5])
    expect(near).toBeGreaterThan(far)
    expect(chartDensityBlock([5, 5, 5], [0, 5, 10]).every(Number.isFinite)).toBe(true)
  })
  it('smooths a wobble and leaves a straight line, ends and all, where it is', () => {
    const straight = Array.from({ length: 40 }, (_, at) => at * 2)
    chartSmoothBlock(straight, 8).forEach((value, at) => expect(value).toBeCloseTo(straight[at], 6))
    const wobble = straight.map((value, at) => value + (at % 2 ? 1 : -1))
    expect(Math.abs(chartSmoothBlock(wobble, 5)[20] - 40)).toBeLessThan(0.1)
    expect(chartSmoothBlock(wobble, 0)).toEqual(wobble)
  })
})

describe('the scale and its ruler', () => {
  it('goes there and back, linear and log', () => {
    for (const isLog of [false, true]) {
      const scale = chartScaleBlock([1, 1000], [0, 300], isLog)
      expect(scale.back(scale(40))).toBeCloseTo(40, 9)
    }
    expect(chartScaleBlock([1, 1000], [0, 300], true)(10)).toBeCloseTo(100, 9)
  })
  it('writes round amounts', () => {
    expect(chartStepBlock(1, 5)).toBeCloseTo(0.2, 12)
    expect(chartScaleBlock([0, 1], [0, 100]).round(5)).toEqual([0, 0.2, 0.4, 0.6, 0.8, 1])
    expect(chartScaleBlock([200, 20000], [0, 800], true).round(5)).toEqual([200, 500, 1000, 2000, 5000, 10000, 20000])
    expect(chartDecimalsBlock([0.1, 0.15, 0.2])).toBe(2)
  })
  it('has no two marks closer than the eye can part, and a long one at every amount written', () => {
    for (const scale of [chartScaleBlock([0, 20000], [50, 900]), chartScaleBlock([200, 20000], [50, 900], true), chartScaleBlock([3, 9], [50, 500], true)]) {
      const marks = chartRulerBlock(scale, 6)
      const at = marks.map(mark => mark.at).sort((a, b) => a - b)
      expect(Math.min(...at.slice(1).map((place, one) => place - at[one]))).toBeGreaterThan(4)
      for (const value of scale.round(6)) expect(marks.some(mark => mark.size === 3 && Math.abs(mark.at - scale(value)) < 0.5)).toBe(true)
    }
  })
  it('slides from one scale into another, also from zero, which has no place on a log scale', () => {
    const [from, to] = [chartScaleBlock([0, 100], [0, 200]), chartScaleBlock([1, 100], [0, 200], true)]
    expect(betweenChartScalesBlock(from, to, 0)(50)).toBe(100)
    expect(betweenChartScalesBlock(from, to, 1)(10)).toBeCloseTo(100, 9)
    expect(Number.isFinite(betweenChartScalesBlock(from, to, 0.5)(0))).toBe(true)
  })
})

describe('the shapes', () => {
  it('never swings past what was measured', () => {
    const path = chartCurveBlock([0, 10, 20, 30], [0, 0, 100, 100])
    const ys = [...path.matchAll(/-?[\d.]+ (-?[\d.]+)/g)].map(one => Number(one[1]))
    expect(Math.min(...ys)).toBe(0)
    expect(Math.max(...ys)).toBe(100)
    expect(chartBandBlock([0, 10, 20], [1, 2, 3], [0, 1, 2]).endsWith('Z')).toBe(true)
  })
  it('keeps names apart and inside', () => {
    const own = chartNamesApartBlock([100, 101, 300], 27, 0, 200)
    expect(own[1] - own[0]).toBeGreaterThanOrEqual(27)
    expect(Math.max(...own)).toBeLessThanOrEqual(200)
  })
  it('draws points too close to part as one, but never the last', () => {
    expect(chartCrowdsBlock([0, 10, 11, 12, 13])).toEqual([[0], [1, 2, 3], [4]])
  })
})

describe('what is drawn of what was given', () => {
  const LINES = [
    { name: 'Base', isBaseline: true, points: [{ x: 1, runs: [1, 2, 3] }, { x: 2, runs: [2, 3, 4] }] },
    { name: 'New', points: [{ x: 1, runs: [2, 3, 4] }, { x: 2, runs: [2.5, 3.5, 4.5] }] },
  ]
  it('takes the baseline away run by run, only where every run has its own', () => {
    expect(scienceCanDifferBlock(LINES)).toBe(true)
    expect(scienceCanDifferBlock([LINES[0], { name: 'Short', points: [{ x: 1, runs: [1, 2] }] }])).toBe(false)
    const [, less] = scienceDrawnLinesBlock(LINES, sciencePlacesBlock(LINES), 0, true)
    expect(less.amounts).toMatchObject([{ value: 1, low: 1, high: 1 }, { value: 0.5, low: 0.5, high: 0.5 }])
  })
  it('compares a row with the baseline of its own group, and says when one cannot tell', () => {
    const rows = [['A', 6, 9], ['A', 31, 9], ['B', 30, 9], ['B', 31, 9]].map(([group, value], at) => ({ key: String(at), name: at % 2 ? 'New' : 'Base', group: group as string, value: value as number, of: 60 }))
    const own = scienceComparedBlock(rows, 'Base', false)
    expect(own.map(one => one.isBase)).toEqual([true, false, true, false])
    expect(own.map(one => one.isDifferent)).toEqual([false, true, false, false])
    expect(scienceComparedBlock([{ key: 'n', name: 'Not run', value: null }], null, false)[0]).toMatchObject({ amount: null, difference: null })
  })
  it('does not call one run each, or two bare amounts, a difference it is sure of', () => {
    const told = (base: object, other: object, isPaired = false) => scienceComparedBlock([{ key: 'a', name: 'Base', ...base }, { key: 'b', name: 'New', ...other }], 'Base', isPaired)[1]
    for (const own of [told({ runs: [1] }, { runs: [2] }, true), told({ runs: [1] }, { runs: [2, 2.1, 2.2] }), told({ value: 1 }, { value: 2 })]) {
      expect(own).toMatchObject({ isDifferent: false, hasInterval: false })
      expect(own.difference!.value).toBeCloseTo(own.amount!.value - 1)
    }
    expect(told({ runs: [1, 1, 1] }, { runs: [2, 2, 2] })).toMatchObject({ isDifferent: true, hasInterval: true })
    expect(told({ value: 1 }, { value: 2, low: 1.8, high: 2.2 })).toMatchObject({ isDifferent: true, hasInterval: true })
  })
  it('writes as many decimals as the interval is worth', () => {
    expect(scienceDecimalsBlock([{ value: 0.7025, low: 0.689, high: 0.716 }])).toBe(3)
    expect(scienceDecimalsBlock([{ value: 1200, low: 1100, high: 1300 }])).toBe(0)
    expect(scienceDecimalsBlock([])).toBe(0)
  })
})

describe('small amounts', () => {
  it('are never written as nothing', () => {
    expect([0.0004, 0.25, 3, 0, -0.00031].map(value => chartFineDecimalsBlock(value, 2))).toEqual([5, 2, 2, 2, 5])
    expect(chartDecimalsBlock([1e-7, 2e-7, 3e-7])).toBe(7)
  })
  it('get a line chart ends of their own; whole ones keep theirs', () => {
    expect(chartLineEndsBlock([0.01, 0.03])).toEqual([0.01, 0.03])
    expect(chartLineEndsBlock([0.0123, 0.0291])).toEqual([0.01, 0.03])
    expect(chartLineEndsBlock([-0.02, 0.013])).toEqual([-0.02, 0.02])
    expect(chartLineEndsBlock([70, 74])).toEqual([69, 75])
    expect(chartLineEndsBlock([5, 5])).toEqual([4, 6])
  })
  it('and those ends give amounts that stand evenly', () => {
    const uneven: string[] = []
    for (const count of [3, 5]) for (const low of [-40, 0, 0.2, 3, 70.6, 118, 1234, 98_700]) for (const span of [1, 2.1, 3, 5.5, 8, 13, 27, 64, 150, 333, 1010, 7300, 52_000]) {
      const [from, to] = chartLineEndsBlock([low, low + span], count)
      const at: number[] = getTickValuesFixedDomain([from, to], count, true)
      const gaps = at.slice(1).map((value, index) => value - at[index])
      if (from > low || to < low + span || (low >= 0 && from < 0) || gaps.some(gap => Math.abs(gap - gaps[0]) > 1e-6)) uneven.push(`${low} + ${span}, ${count}: ${at.join(' ')}`)
    }
    expect(uneven).toEqual([])
  })
})
