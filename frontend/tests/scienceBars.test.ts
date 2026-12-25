import { describe, expect, it } from 'vitest'
import type { ScienceBarRowBlock, ScienceBarsBlock } from '@/components/lego_blocks/units/ui/scienceChartTypesBlock'
import { chartNamesShortBlock, chartWordsWidthBlock } from '@/services/lego_blocks/units/chartNamesBlock'
import { scienceBarPiecesBlock, scienceBarsPlanBlock } from '@/services/lego_blocks/units/scienceBarsReadBlock'

// Made-up beds and crops.
const row = (name: string, values: Array<number | null>, more: Partial<ScienceBarRowBlock> = {}): ScienceBarRowBlock => ({ key: name, name, values, ...more })
const series = (count: number) => Array.from({ length: count }, (_, at) => ({ key: `${at}`, name: `Crop ${at}` }))
const plan = (rows: ScienceBarRowBlock[], more: Partial<ScienceBarsBlock> = {}, width = 860) => scienceBarsPlanBlock({ rows, series: series(rows[0].values.length), layout: 'stack', width, isNarrow: width < 560, say: String, ...more })

describe('names beside a chart', () => {
  it('are whole where they fit, and else keep the part that tells them apart', () => {
    expect(chartNamesShortBlock(['Tomato', 'Kale'], 200)).toEqual(['Tomato', 'Kale'])
    const long = ['Bed 1050, sown on Dec 17, 2027 in the north', 'Bed 1100, sown on Dec 17, 2027 in the north', 'Bed 1100, sown on Jun 16, 2028 in the north']
    for (const room of [90, 120, 160]) {
      const short = chartNamesShortBlock(long, room)
      expect(new Set(short).size, `${room}: ${short.join(' | ')}`).toBe(3)
      for (const words of short) expect(chartWordsWidthBlock(words)).toBeLessThanOrEqual(room)
    }
    // The same name twice stays the same: only its row can tell them apart.
    expect(new Set(chartNamesShortBlock([long[0], long[0]], 90)).size).toBe(1)
  })
})

describe('where the bars stand', () => {
  it('take less room over them where they are small', () => {
    const beds = [row('North', [12]), row('South', [7])]
    const [small, usual] = [plan(beds, { tall: 90, isSmall: true }), plan(beds, { tall: 90 })]
    expect(small.height).toBeLessThan(usual.height)
    expect(small.panels[0].range[0] - small.panels[0].range[1]).toBe(90)
  })
  it('write every amount of bars beside each other or none, and leave a loss room for its own', () => {
    const beds = [row('North', [12, -4]), row('South', [7, 30])]
    const side = plan(beds, { layout: 'side' })
    expect(side.hasTotals).toBe(true)
    expect(side.domain[0]).toBeLessThan(-4)
    expect(plan(beds, { layout: 'side', say: value => `${value} buckets of water` }).hasTotals).toBe(false)
  })
  it('stand while every name fits under its bar, and lie as soon as one does not; time always stands', () => {
    expect(plan([row('North', [4]), row('South', [2])]).isLying).toBe(false)
    const long = Array.from({ length: 9 }, (_, at) => row(`A bed with a long name ${at}`, [at + 1]))
    const lying = plan(long)
    expect([lying.isLying, lying.isOver, lying.rows.every(one => !one.isShort)]).toEqual([true, false, true])
    expect(plan(long, {}, 340)).toMatchObject({ isLying: true, isOver: true })
    const months = plan(Array.from({ length: 60 }, (_, at) => row(`Month ${at}`, [at])), { isTime: true })
    expect(months.isLying).toBe(false)
    expect(months.rows[59].hasName).toBe(true)
    expect(months.rows.filter(one => one.hasName).length).toBeLessThan(20)
  })

  it('keeps a name whole where it fits beside its own note, though another one\'s does not', () => {
    const rows = [row('2026, the first quarter of the year', [4], { note: 'a very long note about this one' }), row('2026, all that is expected', [9], { note: 'short' })]
    expect(plan(rows, { isLying: true }, 311).rows.map(one => one.isShort)).toEqual([true, false])
  })

  it('grows downwards with the rows', () => {
    const height = (count: number) => plan(Array.from({ length: count }, (_, at) => row(`A bed with a long name ${at}`, [at + 1]))).height
    expect(height(300)).toBeGreaterThan(height(40) * 6)
  })

  it('puts colours that would be too thin beside each other in small charts of their own', () => {
    const rows = Array.from({ length: 12 }, (_, at) => row(`Long bed name number ${at}`, [1, 2, 3]))
    expect(plan(rows, { layout: 'side' }).panels.map(panel => panel.name)).toEqual(['Crop 0', 'Crop 1', 'Crop 2'])
    const six = rows.map(one => ({ ...one, values: [1, 2, 3, 4, 5, 6] }))
    expect(plan(six, { layout: 'side' }, 340)).toMatchObject({ lanes: 6, panels: [{ series: [0, 1, 2, 3, 4, 5] }] })
  })

  it('is not pressed flat by what all the others make together, nor by amounts below zero', () => {
    // A little under the lowest, where its own words stand
    expect(plan([row('a', [5]), row('b', [-2]), row('9 others', [900], { isRest: true })]).domain[0]).toBeLessThan(-2)
    expect(plan([row('a', [5]), row('b', [-2]), row('9 others', [900], { isRest: true })]).domain[0]).toBeGreaterThan(-3)
    expect(plan([row('a', [5]), row('b', [-2]), row('9 others', [900], { isRest: true })]).domain[1]).toBe(5)
  })
})

it('reckons words no narrower than the interface draws them, so that a long name stays clear of its bar', () => {
  // Measured in Chrome in the interface's letters, at 12.5 px
  const drawn: Array<[string, number]> = [['The very tall climbing bean from the far corner of the lower', 344.2], ['Reading papers and taking notes', 192], ['Meetings with the group', 142.2], ['Broad beans, second sowing', 168], ['UNITED STATES OF AMERICA', 173.8]]
  for (const [words, width] of drawn) {
    expect(chartWordsWidthBlock(words, 12.5), words).toBeGreaterThanOrEqual(width)
    expect(chartWordsWidthBlock(words, 12.5), words).toBeLessThan(width * 1.06)
  }
})

describe('the pieces of a bar', () => {
  it('pile up on both sides of zero, and as shares of the whole', () => {
    const ends = (values: number[], layout: ScienceBarsBlock['layout']) => scienceBarPiecesBlock(row('a', values), values.map((_, at) => at), layout).map(piece => [piece.from, piece.to, piece.isEnd])
    expect(ends([2, -1, 3], 'stack')).toEqual([[0, 2, false], [0, -1, true], [2, 5, true]])
    expect(ends([1, 3], 'share')).toEqual([[0, 0.25, false], [0.25, 1, true]])
    expect(ends([1, 0, 3], 'side')).toEqual([[0, 1, true], [0, 3, true]])
  })
})
