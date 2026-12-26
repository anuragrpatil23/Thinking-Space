import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
// @ts-expect-error a script without types
import { graphicsToLower, lowerLimits, overLimits, settled, throughPlaces } from '../scripts/look-app/holdPlaces.mjs'
// @ts-expect-error a script without types
import { usedTabData } from '../scripts/look-app/usedTabData.mjs'

const measured = { made: 10, grows: 0.2, keeps: 3, graphics: 100, moves: [] as string[], makers: ['9 MB readAll < TabOrch', '0 MB small'], growers: ['14 MB remember < onReturn'] }
const limits = { 'any other place': { made: 40, grows: 3, keeps: 12, graphics: 160 }, '/note': { made: 20, grows: 2, keeps: 5, graphics: 130, moves: ['cm-blink'] } }

describe('a place and its limit', () => {
  it('says the place, the number, the limit and who did it', () => {
    expect(overLimits('/note', measured, limits)).toEqual([])
    const [made, ...more] = overLimits('/note', { ...measured, made: 266 }, limits)
    expect(more).toEqual([])
    expect(made).toMatch(/^\/note: 266 MB made on opening; the limit is 20\n\s+most of it: 9 MB readAll < TabOrch$/)
    expect(overLimits('/note', { ...measured, grows: 15 }, limits)[0]).toContain('14 MB remember < onReturn')
  })

  it('holds a new tab without a line of its own', () => {
    expect(overLimits('/tab/new', { ...measured, made: 39 }, limits)).toEqual([])
    expect(overLimits('/tab/new', { ...measured, made: 41, moves: ['spin on div.x'] }, limits)).toHaveLength(2)
  })

  it('names what still moves, but not what may', () => {
    expect(overLimits('/note', { ...measured, moves: ['cm-blink2 on div.caret'] }, limits)).toEqual([])
    expect(overLimits('/note', { ...measured, moves: ['cm-blink2 on div.caret', 'spin on div.x'] }, limits)).toEqual(['/note: still runs after a minute untouched: spin on div.x'])
  })

  it('goes down when the place became lighter, never up, and not after a lucky run', () => {
    expect(lowerLimits(limits, { '/note': { ...measured, made: 2, graphics: 99 } })['/note']).toEqual({ ...limits['/note'], made: 7 })
    expect(lowerLimits(limits, { '/note': { ...measured, made: 300, grows: 9, keeps: 90, graphics: 900 }, '/tab/new': measured })).toEqual(limits)
  })

  it('only tells of lighter graphics: a whole hour can be lighter, and a saved limit would then fail the next one', () => {
    const lighter = { '/note': { ...measured, graphics: 1 } }
    expect(lowerLimits(limits, lighter)['/note'].graphics).toBe(limits['/note'].graphics)
    expect(graphicsToLower(limits, lighter)).toEqual([`/note ${limits['/note'].graphics} to 6`])
    expect(graphicsToLower(limits, { '/note': { ...measured, graphics: 900 } })).toEqual([])
  })
})

describe('a place that breaks off', () => {
  /** Rooms are numbered; `breaks` says in which a place gives no answer. */
  async function through(breaks: (place: string, room: number) => boolean, rooms = 1) {
    let made = 0
    const ended: number[] = []
    const done: string[] = []
    const told: string[] = []
    const broke: string[] = await throughPlaces({
      queue: ['/a', '/b', '/c'], rooms, say: (line: string) => told.push(line),
      open: async () => { const n = ++made; return { n, end: () => ended.push(n) } },
      weighOne: async ({ n }: { n: number }, place: string) => { if (breaks(place, n)) throw new Error('Timeout 20000ms exceeded.\n at x'); done.push(place) },
    })
    return { made, ended, done, told, broke }
  }

  it('is named and done once more in a new room, and the others go on', async () => {
    const { made, ended, done, told, broke } = await through((place, room) => place === '/b' && room === 1)
    expect(done).toEqual(['/a', '/c', '/b'])
    expect(told).toEqual(['/b: broke off (Timeout 20000ms exceeded.); once more'])
    expect(broke).toEqual([])
    expect(ended).toEqual([1, 2])
    expect(made).toBe(2)
  })

  it('fails by name when it breaks off twice', async () => {
    const { done, broke } = await through((place) => place === '/b', 2)
    expect(done.sort()).toEqual(['/a', '/c'])
    expect(broke).toEqual(['/b: could not be weighed, twice: Timeout 20000ms exceeded.'])
  })
})

describe('a number that is still moving', () => {
  const reads = (...numbers: number[]) => { let at = 0; return async () => numbers[Math.min(at++, numbers.length - 1)] }
  const wait = async () => {}

  it('is read once it stands still, on whichever side of the step the first reading fell', async () => {
    expect(await settled(reads(20.01, 20.9, 20.9, 20.9), wait)).toBe(20.9)
    expect(await settled(reads(20.9, 20.01, 20.9, 20.9, 20.9), wait)).toBe(20.9)
    expect(await settled(reads(24.8, 24.04), wait)).toBe(24.04)
  })

  it('that never stands still is given all the same: what grows is not hidden', async () => {
    let mb = 20
    expect(await settled(async () => mb++, wait, 15)).toBe(34)
  })
})

describe('made-up data of a tab in use', () => {
  const root = mkdtempSync(join(tmpdir(), 'tabs-'))
  afterAll(() => { rmSync(root, { recursive: true, force: true }) })

  it('is as much as the tab says it keeps, whatever else its file brings in', async () => {
    mkdirSync(join(root, 'my-tabs', 'pots'), { recursive: true })
    writeFileSync(join(root, 'my-tabs', 'pots', 'potsBlock.ts'), `
      import { useThing } from '@/kit/UIKit'
      import { defineTabCollectionOrch, defineTabLogOrch, tabField } from '@/kit/DataKit'
      const other = useThing().deep.call(3)
      export const pots = defineTabCollectionOrch({ tab: 'pots', name: 'pots', fields: { size: tabField.number(), glaze: tabField.choice(['matt', 'clear']), other } })
      export const firings = defineTabLogOrch({ tab: 'pots', name: 'firings', key: 'code', columns: { code: tabField.text(), day: tabField.date() } })`)
    const files: Array<{ path: string; text: string }> = await usedTabData(root)
    const notes = files.filter(({ path }) => /^personal-tabs\/pots\/pots\/[\w-]+\.md$/.test(path))
    expect(notes).toHaveLength(200)
    expect(notes[1].text).toMatch(/size: 37\nglaze: "clear"\ntab_record: pots\/pots\n/)
    const log = files.find(({ path }) => path === 'personal-tabs/pots/firings.csv')!.text.trim().split('\n')
    expect(log[0]).toBe('code,day')
    expect(new Set(log).size).toBe(1001)
  })
})
