import { describe, expect, it } from 'vitest'
import type { ScienceTimeLineBlock } from '@/components/lego_blocks/units/ui/scienceChartTypesBlock'
import { scienceTimeRangeBlock } from '@/components/lego_blocks/units/ui/ScienceTimeBlock'
import { chartScaleBlock } from '@/services/lego_blocks/units/chartScaleBlock'
import { scienceChangeWordsBlock, scienceNearestTimeBlock, scienceTimeClearBlock, scienceTimeEdgePlacesBlock, scienceTimeInsideWordsBlock, scienceTimeInTheWayBlock, scienceTimePathBlock, scienceTimePieceWordsBlock, scienceTimeRulerBlock, scienceTimeSpanBlock, scienceTimeStretchBlock, scienceTimeValueBlock, scienceTimeWordsBlock } from '@/services/lego_blocks/units/scienceTimeReadBlock'

const day = (words: string) => Date.parse(`${words}T12:00:00Z`)
const x = chartScaleBlock([0, 100], [50, 450])
const y = chartScaleBlock([0, 100], [300, 0])
const line = (points: Array<[number, number | null]>, more: Partial<ScienceTimeLineBlock> = {}): ScienceTimeLineBlock => ({ key: 'a', name: 'A', points: points.map(([at, value]) => ({ at, value })), ...more })

describe('the days along the bottom', () => {
  it('are months with their year where it starts, fewer where it is narrow, and days for a short stretch', () => {
    const [from, to] = [day('2025-12-24'), day('2026-12-24')]
    const wide = scienceTimeWordsBlock(from, to, 800)
    expect(wide.slice(0, 2)).toMatchObject([{ label: 'Jan', under: '2026' }, { label: 'Feb', under: undefined }])
    expect(scienceTimeWordsBlock(from, to, 240).map(one => one.label)).toEqual(['Jan', 'Apr', 'Jul', 'Oct'])
    expect(scienceTimeWordsBlock(day('2015-06-01'), to, 400).every(one => /^20\d\d$/.test(one.label))).toBe(true)
    expect(scienceTimeWordsBlock(day('2026-12-01'), to, 800)[0]).toMatchObject({ label: 'Dec 1', under: '2026' })
  })
})

describe('the ruler along the days', () => {
  it('has weeks, months or quarters between the written ones, by how much is shown, and never a comb', () => {
    const to = day('2026-12-24')
    const year = scienceTimeRulerBlock(day('2025-12-24'), to, 800)
    expect(year.filter(mark => mark.size === 3)).toHaveLength(12)
    expect(year.filter(mark => mark.size === 1).length).toBeGreaterThan(30)
    const two = scienceTimeRulerBlock(day('2024-12-24'), to, 420)
    expect(two.map(mark => new Date(mark.at).getUTCDate()).every(date => date === 1)).toBe(true)
    for (const [from, width] of [['2026-12-01', 800], ['2026-10-20', 300], ['2025-12-24', 240], ['2021-01-01', 800], ['1990-01-01', 500]] as const) {
      const [start, marks] = [day(from), scienceTimeRulerBlock(day(from), to, width)]
      const at = marks.map(mark => ((mark.at - start) / (to - start)) * width)
      expect(Math.min(...at.slice(1).map((one, place) => one - at[place]))).toBeGreaterThan(7)
      const written = scienceTimeWordsBlock(start, to, width).map(one => one.at)
      expect(marks.filter(mark => mark.size === 3).map(mark => mark.at)).toEqual(expect.arrayContaining(written))
    }
  })
})

describe('a line over days', () => {
  it('goes through every day as it was, breaks at a gap, and steps where it holds', () => {
    // One day's peak among a thousand others is still there.
    const many = line(Array.from({ length: 1000 }, (_, at): [number, number] => [at / 10, at === 500 ? 97 : 10]))
    expect(scienceTimePathBlock(many, x, y)).toContain(`${x(50).toFixed(1)} ${y(97).toFixed(1)}`)
    expect(scienceTimePathBlock(line([[0, 1], [10, null], [20, 2], [30, 3]]), x, y).match(/M/g)).toHaveLength(2)
    expect(scienceTimePathBlock(line([[0, 1], [50, 2]], { look: 'steps' }), x, y)).toMatch(/^M\S+ \S+H\S+V\S+$/)
  })
  it('is read at the day itself, and holds between days only in steps', () => {
    const points: Array<[number, number]> = [[0, 1], [10, 2]]
    expect([scienceTimeValueBlock(line(points), 10), scienceTimeValueBlock(line(points), 5), scienceTimeValueBlock(line(points, { look: 'steps' }), 5)]).toEqual([2, null, 1])
    expect([scienceNearestTimeBlock([0, 10, 20], 14), scienceNearestTimeBlock([0, 10, 20], 16), scienceNearestTimeBlock([0], 9)]).toEqual([1, 2, 0])
  })
})

describe('a stretch of days', () => {
  it('goes from the first to the last amount in it, and says by how much and by what share', () => {
    const one = line([[0, null], [10, 40], [20, 50], [30, 60], [40, null]])
    expect(scienceTimeStretchBlock(one, 5, 45)).toEqual({ from: { at: 10, value: 40 }, to: { at: 30, value: 60 } })
    expect(scienceTimeStretchBlock(one, 25, 35)).toBeNull()
    const dollars = (value: number) => `$${value.toFixed(2)}`
    expect(scienceChangeWordsBlock(40, 60, dollars)).toEqual({ much: '+$20.00', share: '+50%' })
    expect(scienceChangeWordsBlock(60, 40, dollars)).toEqual({ much: '−$20.00', share: '−33%' })
    // Nothing grows by a share of a loss, and shares are apart by points.
    expect(scienceChangeWordsBlock(-5, 5, dollars).share).toBeNull()
    expect(scienceChangeWordsBlock(40, 55, value => `${value}%`)).toEqual({ much: '+15 points', share: null })
  })
  it('names its days, the year once where it is one', () => {
    expect(scienceTimeSpanBlock(day('2026-03-03'), day('2026-06-02'))).toBe('Mar 3 to Jun 2, 2026')
    expect(scienceTimeSpanBlock(day('2025-12-30'), day('2026-01-02'))).toBe('Dec 30, 2025 to Jan 2, 2026')
  })
})

describe('words', () => {
  const way = scienceTimeInTheWayBlock([line([[0, 50], [50, 50], [100, 90]])], x, y)
  it('never lie on the line: they move along, get shorter, or stay away', () => {
    const at = scienceTimeClearBlock(80, 60, 440, 140, 155, way)
    expect(at === null || at > x(50)).toBe(true)
    const { titles, labels } = scienceTimePieceWordsBlock([{ key: 'p', from: 0, to: 40, low: 0, high: 48, color: 'red', title: { words: 'Year', more: 'much' }, label: 'Q1' }, { key: 'flat', from: 60, to: 100, low: 0, high: 2, color: 'red', label: 'no room' }], x, y, way)
    expect(titles).toEqual([])
    expect(labels.map(one => one.key)).toEqual(['p'])
  })
  it('at the edge keep apart, and the badge keeps its own height', () => {
    const places = scienceTimeEdgePlacesBlock([{ key: 'low', value: 50, label: '$50', note: 'begins' }, { key: 'now', value: 52, label: '$52', isBadge: true }], y, 0, 300)
    expect(places.get('now')).toBe(y(52))
    expect(Math.abs(places.get('low')! - y(52))).toBeGreaterThanOrEqual(28)
  })
  it('in a narrow picture stand inside it, clear of the line and of each other', () => {
    const inside = scienceTimeInsideWordsBlock([{ key: 'high', value: 95, label: '$95', note: 'top' }, { key: 'low', value: 20, label: '$20', note: 'begins' }, { key: 'now', value: 90, label: '$90', isBadge: true }], y, 50, 450, way)
    expect(inside.map(one => one.key)).toEqual(['high', 'low'])
    for (const one of inside) expect(way.some(spot => spot.x1 > one.x && spot.x0 < one.x + 30 && spot.y1 > one.y - 9 && spot.y0 < one.y)).toBe(false)
  })
})

describe('the ends of the side', () => {
  const ends = (...values: number[]) => scienceTimeRangeBlock({ kind: 'time', title: 'A', y: { name: 'A' }, lines: [line(values.map((value, at) => [at, value]))] }, 0, 10, false, false)
  it('never go below zero where no amount does, also for a line that is always zero', () => {
    expect(ends(0, 0, 0)).toEqual([0, 1])
    expect(ends(0, 4)[0]).toBe(0)
    expect(ends(8, 8)[0]).toBeGreaterThan(0)
    expect(ends(-1, 1)[0]).toBeLessThan(-1)
  })
})
