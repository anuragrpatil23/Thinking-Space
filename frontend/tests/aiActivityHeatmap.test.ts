import { describe, expect, it } from 'vitest'
import {
  currentSetBoxesBlock,
  heatmapColumnsBlock,
  heatmapMonthsBlock,
  stripCellSizeBlock,
  type HeatmapDayBlock,
} from '@/services/lego_blocks/units/aiActivityHeatmapBlock'

const HOUR = 3_600_000
const day = (messages: Record<string, number>, hours: Record<string, number> = {}): HeatmapDayBlock => ({
  totalMsgs: Object.values(messages).reduce((sum, n) => sum + n, 0),
  byProject: messages,
  byChainProjectDurationMs: Object.fromEntries(Object.entries(hours).map(([name, h]) => [name, h * HOUR])),
})
const columns = (over: Partial<Parameters<typeof heatmapColumnsBlock>[0]> = {}) => heatmapColumnsBlock({
  dayMap: new Map(), startIso: '2026-10-01', endIso: '2026-12-24', todayIso: '2026-12-24',
  strip: false, containerWidth: 0, filterProject: null, workMix: null, ...over,
})
const dates = (list: ReturnType<typeof columns>) => list.flat().map(cell => cell.date)

describe('the days of the heatmap', () => {
  it('stand in whole weeks from Monday, to the end of this month', () => {
    const grid = columns()
    expect(grid.every(week => week.length === 7)).toBe(true)
    expect(dates(grid)[0]).toBe('2026-09-28')
    expect(dates(grid)).toContain('2026-12-31')
  })

  it('stand in a row for a short range: today in the middle of a week, near the end of a fortnight', () => {
    const week = { strip: true, startIso: '2026-12-18' }
    expect(dates(columns(week))).toHaveLength(11)
    expect(dates(columns(week))[5]).toBe('2026-12-24')
    expect(dates(columns({ ...week, containerWidth: 340 }))).toEqual(['2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26'])
    const fortnight = dates(columns({ strip: true, startIso: '2026-12-11' }))
    expect([fortnight[0], fortnight[fortnight.length - 1]]).toEqual(['2026-12-11', '2026-12-28'])
  })

  it('are as strong as their messages against the busiest, and coloured by the project with the most time', () => {
    const dayMap = new Map([
      ['2026-12-22', day({ Chatty: 30, Long: 10 }, { Chatty: 1, Long: 4, '[noise]': 9 })],
      ['2026-12-23', day({ Chatty: 20 })],
    ])
    const at = (list: ReturnType<typeof columns>, date: string) => list.flat().find(cell => cell.date === date)
    expect(at(columns({ dayMap }), '2026-12-22')).toMatchObject({ msgs: 40, intensity: 1, topProject: 'Long' })
    expect(at(columns({ dayMap }), '2026-12-23')).toMatchObject({ msgs: 20, intensity: 0.5, topProject: 'Chatty' })
    expect(at(columns({ dayMap, filterProject: 'Long' }), '2026-12-22')).toMatchObject({ msgs: 10, intensity: 1, topProject: 'Long' })
    const workMix = { kindByProject: { Long: 'thinking', Chatty: 'building' } as const, poolHours: 4 }
    expect(at(columns({ dayMap, workMix, filterProject: 'Chatty' }), '2026-12-22')?.workMix?.hoursByKind).toMatchObject({ thinking: 0, building: 1 })
  })
})

it('a month begins in the week that holds its first day, and a label never runs into the last', () => {
  const months = heatmapMonthsBlock(columns())
  expect(months.map(({ col, month, label }) => [col, month, label])).toEqual([[0, 8, 'Sep'], [1, 9, null], [4, 10, 'Nov'], [9, 11, 'Dec'], [13, 0, 'Jan ’27']])
})

it('today’s set of three is one box, or two where it runs over a Sunday', () => {
  const sizes = (todayIso: string) => currentSetBoxesBlock(columns({ todayIso }), todayIso, false, null).map(box => box.bottomRow - box.topRow + 1)
  expect(sizes('2026-12-24')).toEqual([3])
  expect(sizes('2026-12-20')).toEqual([2, 1])
  const strip = columns({ strip: true, startIso: '2026-12-18' })
  expect(currentSetBoxesBlock(strip, '2026-12-24', true, null)).toMatchObject([{ colSpan: 3 }])
  expect(currentSetBoxesBlock(strip, '2026-12-24', true, '2026-12-23')).toEqual([])
})

it('a strip spans its card between the smallest and the largest day', () => {
  expect(stripCellSizeBlock(11, 0)).toEqual({ cellPx: 44, cellGap: 14 })
  expect(stripCellSizeBlock(11, 5000)).toEqual({ cellPx: 44, cellGap: 40 })
  expect(stripCellSizeBlock(18, 300)).toEqual({ cellPx: 36, cellGap: 14 })
})
