import { describe, expect, it } from 'vitest'
import { scienceNameLinesBlock, sciencePartHuesBlock, sciencePartsKeyBlock, scienceReadWholesBlock, scienceSharesBlock, scienceStandingBarsBlock } from '@/services/lego_blocks/units/sciencePartsReadBlock'
import type { SciencePartBlock, ScienceWholeBlock } from '@/components/lego_blocks/units/ui/scienceChartTypesBlock'

const parts: SciencePartBlock[] = [
  { key: 'hit', name: 'says so', group: 'Changed' }, { key: 'miss', name: 'does not', group: 'Changed' },
  { key: 'alarm', name: 'says so', group: 'Same' }, { key: 'quiet', name: 'does not', group: 'Same' },
  { key: 'lost', name: 'no reply', isLeftOut: true },
]
const whole = (name: string, more: Partial<ScienceWholeBlock> = {}): ScienceWholeBlock => ({ key: `${more.panel}${more.group}${name}`, name, whole: 100, parts: { hit: 30, miss: 10, alarm: 4, quiet: 36, lost: 5 }, ...more })

describe('the parts of a whole', () => {
  it('takes each share of its own group, and leaves the rest of the whole over', () => {
    const [read] = scienceReadWholesBlock({ parts, wholes: [whole('A')] })
    expect(read.shares.map(own => own && [own.hits, own.of])).toEqual([[30, 40], [4, 40]])
    expect(read.rest).toBe(15)
    expect(read.filled.find(one => one.part.key === 'quiet')).toMatchObject({ from: 44, value: 36 })
    // Left out: at the top, with the rest between it and what counts.
    expect(read.filled.find(one => one.part.key === 'lost')).toMatchObject({ from: 95, value: 5 })
  })

  it('is never smaller than its parts, and says nothing of a share of nothing', () => {
    const [over, none] = scienceReadWholesBlock({ parts, wholes: [whole('A', { whole: 50 }), whole('B', { parts: { lost: 100 } })] })
    expect([over.size, over.rest]).toEqual([85, 0])
    expect(none.shares).toEqual([null, null])
  })

  it('without groups gives the first part of the whole; asked for others, gives those', () => {
    const plain = [{ key: 'a', name: 'Right' }, { key: 'b', name: 'Wrong' }]
    expect(scienceSharesBlock({ parts: plain })).toEqual([{ name: 'Right', part: 'a' }])
    const [read] = scienceReadWholesBlock({ parts: plain, shares: [{ name: 'Wrong of answered', part: 'b', of: ['a', 'b'] }], wholes: [{ key: 'x', name: 'X', whole: 90, parts: { a: 30, b: 10 } }] })
    expect(read.shares[0]).toMatchObject({ hits: 10, of: 40 })
  })

  it('gives a group one colour, strong then light, and stripes to what is left out', () => {
    const hues = sciencePartHuesBlock(parts)
    expect(['hit', 'miss', 'alarm', 'quiet'].map(key => hues.get(key)!.color)).toEqual(['var(--science-1)', 'var(--science-1-soft)', 'var(--science-2)', 'var(--science-2-soft)'])
    expect(hues.get('lost')!.isStriped).toBe(true)
  })

  it('breaks names of as many words at the same one', () => {
    expect(scienceNameLinesBlock(['Before', '12 to 1', '8 to 1'], [6, 6, 6])).toEqual([['Before'], ['12', 'to 1'], ['8', 'to 1']])
    expect(scienceNameLinesBlock(['Extraordinarily'], [4])).toEqual([['Extraordin…']])
  })

  it('stands the same bars of each panel under each other, and names them once, under the last', () => {
    const names = ['Before', '12 to 1', '8 to 1', '4 to 1']
    const reads = scienceReadWholesBlock({ parts, wholes: ['One', 'Two'].flatMap(panel => ['Text', 'Drawn', 'Maths'].flatMap(group => names.map(name => whole(name, { panel, group, isBaseline: name === 'Before' })))) })
    for (const width of [340, 700, 1400]) {
      const { rows, width: bar } = scienceStandingBarsBlock(reads, 50, width)
      const bars = rows.map(row => row.groups.flatMap(group => group.bars))
      expect(bars.flat()).toHaveLength(24)
      rows.forEach((row, at) => {
        expect([row.panel, row.hasNames]).toEqual(at % 2 ? ['Two', true] : ['One', false])
        if (at % 2) expect(bars[at].map(one => one.x)).toEqual(bars[at - 1].map(one => one.x))
        bars[at].forEach((one, place) => { if (place > 0) expect(one.x - bars[at][place - 1].x).toBeGreaterThan(bar) })
        expect(bars[at][0].x - bar / 2).toBeGreaterThanOrEqual(50)
        expect(bars[at][bars[at].length - 1].x + bar / 2).toBeLessThanOrEqual(width)
      })
    }
    expect(scienceStandingBarsBlock(reads, 50, 1400).rows).toHaveLength(2)
  })

  it('keeps what each colour is inside its width', () => {
    for (const width of [330, 800, 1300]) for (const word of sciencePartsKeyBlock(parts, 'its own answer', width).words) expect(word.x + word.words.length * 6).toBeLessThanOrEqual(width)
  })
})
