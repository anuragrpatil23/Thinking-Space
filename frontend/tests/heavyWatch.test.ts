import { describe, expect, it } from 'vitest'
import { heavyWatchBlock } from '../electron/src/lego_blocks/heavyWatchBlock'

const MB = 1024 ** 2
const MINUTE = 60_000
const parts = (main: number, graphics: number, page: number) => ({ main: main * MB, graphics: graphics * MB, pages: page * MB, page: page * MB, other: 35 * MB })
const LIGHT = parts(130, 140, 300)
const HEAVY = parts(150, 500, 300)

/** What is said when the app is looked at every five minutes and holds this. */
function said(looks: Array<typeof LIGHT>, every = 5 * MINUTE): string[] {
  const lines: string[] = []
  const look = heavyWatchBlock((line) => { lines.push(line) })
  looks.forEach((each, i) => { look(each, 1_000_000 + i * every) })
  return lines
}

describe('the watch over a heavy app', () => {
  it('says it once it has lasted ten minutes, with the parts', () => {
    expect(said([LIGHT, HEAVY, HEAVY])).toEqual([])
    expect(said([LIGHT, HEAVY, HEAVY, HEAVY])).toEqual(['Heavy for 10 minutes: 985 MB (main 150, graphics 500, page 300, other 35). Not an error.'])
  })

  it('says it of the page alone', () => {
    expect(said(Array(3).fill(parts(100, 100, 401)))).toHaveLength(1)
    expect(said(Array(9).fill(parts(100, 100, 399)))).toEqual([])
  })

  it('says nothing of a moment, and begins anew after it was light or the Mac slept', () => {
    expect(said([HEAVY, HEAVY, LIGHT, HEAVY, HEAVY])).toEqual([])
    expect(said([HEAVY, HEAVY, HEAVY], 30 * MINUTE)).toEqual([])
  })

  it('says it at most once an hour', () => {
    expect(said(Array(14).fill(HEAVY))).toHaveLength(1)
    expect(said(Array(16).fill(HEAVY))).toHaveLength(2)
  })
})
