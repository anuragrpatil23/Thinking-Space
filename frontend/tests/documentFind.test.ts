// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { findRangesBlock } from '@/components/lego_blocks/units/findRangesBlock'
import {
  FIND_PARTS_AT_ONCE_BLOCK,
  findInTextBlock,
  findNeedleBlock,
  startDocumentFindBlock,
  type DocumentFindSpotBlock,
  type DocumentFindStateBlock,
} from '@/services/lego_blocks/units/documentFindBlock'

const found = (text: string, typed: string) => findInTextBlock(text, findNeedleBlock(typed)).map(({ from, to }) => text.slice(from, to))
const settle = async () => { for (let i = 0; i < 2000; i += 1) await Promise.resolve() }

describe('finding words in a text', () => {
  it('does not mind capitals, accents or joined letters', () => {
    expect(found('Café, CAFE, cafe\u0301', 'cafe')).toEqual(['Café', 'CAFE', 'cafe'].map((word, i) => (i === 2 ? 'cafe\u0301'.slice(0, 4) : word)))
    expect(found('the ﬁrst', 'first')).toEqual(['ﬁrst'])
    expect(found('Naive', 'naïve')).toEqual(['Naive'])
  })
  it('finds words over a line end, and a word split by one', () => {
    expect(found('the quiet\n  harbour', 'quiet harbour')).toEqual(['quiet\n  harbour'])
    expect(found('a light-\nhouse', 'lighthouse')).toEqual(['light-\nhouse'])
    expect(found('a well-\nknown and well-known', 'well-known')).toEqual(['well-\nknown', 'well-known'])
  })
  it('keeps a hyphen that is not inside a word', () => {
    expect(found('1-2 and 12', '12')).toEqual(['12'])
    expect(found('this - that', 'this that')).toEqual([])
  })
  it('looks for nothing when nothing is typed', () => {
    expect(findNeedleBlock('  ')).toBe('')
    expect(found('words', ' ')).toEqual([])
  })
  it('gives one range for words that cross elements, and none across paragraphs', () => {
    document.body.innerHTML = '<p>a qu<i>iet</i> <b>harbour</b></p><p>end</p><p>less</p><script>quiet</script>'
    expect(findRangesBlock(document.body, 'quiet harbour').map(String)).toEqual(['quiet harbour'])
    expect(findRangesBlock(document.body, 'endless')).toEqual([])
    expect(findRangesBlock(document.body, 'quiet')).toHaveLength(1)
  })
})

describe('a search through a long document', () => {
  const start = (counts: (part: number) => number, startPart = 0, parts = 900, hasText = true) => {
    const states: DocumentFindStateBlock[] = []
    const shown: DocumentFindSpotBlock[] = []
    const order: number[] = []
    let now = 0
    let most = 0
    const read = vi.fn(async (part: number) => {
      order.push(part)
      most = Math.max(most, ++now)
      await Promise.resolve()
      now -= 1
      return { count: counts(part), hasText }
    })
    const run = startDocumentFindBlock({ parts, startPart, read, onChange: (state) => states.push(state), onShow: (spot) => shown.push(spot) })
    return { run, read, states, shown, order, most: () => most }
  }

  it('reads every page once, a few at a time, from the page being read round to the one before it', async () => {
    const search = start((part) => (part === 10 || part === 700 ? 2 : 0), 500)
    await settle()
    expect(search.read).toHaveBeenCalledTimes(900)
    expect(search.most()).toBe(FIND_PARTS_AT_ONCE_BLOCK)
    expect(search.order[0]).toBe(500)
    expect(search.order[899]).toBe(499)
    expect(search.shown).toEqual([{ part: 700, index: 0 }])
    expect(search.states[search.states.length - 1]).toEqual({ total: 4, position: 2, done: true, hasText: true })
  })

  it('stops reading when it is closed or something else is typed', async () => {
    const search = start(() => 1)
    search.run.stop()
    await settle()
    expect(search.read.mock.calls.length).toBeLessThanOrEqual(FIND_PARTS_AT_ONCE_BLOCK)
    expect(search.states).toEqual([])
  })

  it('goes on and back through every one, round both ends, and reads nothing to do it', async () => {
    const search = start((part) => [2, 0, 1][part], 0, 3)
    await settle()
    const reads = search.read.mock.calls.length
    for (const direction of [1, 1, 1, -1] as const) search.run.step(direction)
    expect(search.shown).toEqual([[0, 0], [0, 1], [2, 0], [0, 0], [2, 0]].map(([part, index]) => ({ part, index })))
    expect(search.states[search.states.length - 1]?.position).toBe(2)
    expect(search.read).toHaveBeenCalledTimes(reads)
  })

  it('knows a scan only when every page has been read', async () => {
    const search = start(() => 0, 0, 12, false)
    await settle()
    expect(search.states.map((state) => state.hasText)).toEqual([true, true, false])
  })

  it('goes on past a page that cannot be read', async () => {
    const shown: DocumentFindSpotBlock[] = []
    startDocumentFindBlock({ parts: 9, startPart: 0, read: async (part) => { if (part < 8) throw new Error('bad page'); return { count: 1, hasText: true } }, onChange: () => undefined, onShow: (spot) => shown.push(spot) })
    await settle()
    expect(shown).toEqual([{ part: 8, index: 0 }])
  })
})
