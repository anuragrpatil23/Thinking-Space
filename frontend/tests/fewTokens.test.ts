import { describe, expect, it } from 'vitest'
// @ts-expect-error plain ES module script, no type declarations
import { findInKit, readKit } from '../scripts/kit-find.mjs'
// @ts-expect-error plain ES module script, no type declarations
import { whatFailed } from '../scripts/what-failed.mjs'
// @ts-expect-error plain ES module script, no type declarations
import { sheetPlaces } from '../scripts/look/sheet.mjs'

// The tools that keep work on this app cheap for whoever pays for an AI's tokens (CLAUDE.md, "Spend Few Tokens").

describe('npm run kit', () => {
  const pieces = readKit()
  const first = (...words: string[]) => findInKit(words, pieces).map((piece: { name: string }) => piece.name)
  it('names the piece for what one wants to do, whatever the form of the word', () => {
    expect(first('calendars')[0]).toBe('CalendarMonthBlock')
    expect(first('results', 'intervals')[0]).toBe('ScienceChartBlock')
    expect(first('delete', 'undo')[0]).toBe('openTabUndoBlock')
    expect(first('compare', 'columns')).toContain('DataTableBlock')
    expect(first('xyzzy')).toEqual([])
  })
  it('answers with a handful', () => expect(first('day', 'number', 'list', 'table').length).toBeLessThanOrEqual(6))
})

describe('what a failed check says', () => {
  it('is the failure, without colours, stack and drawn page', () => {
    const out = [' ✓ tests/fine.test.ts (3 tests)', '⎯⎯⎯ Failed Tests 1 ⎯⎯⎯', '\u001b[31m FAIL \u001b[39m tests/a.test.ts > adds', 'AssertionError: expected 1 to be 2', '- Expected', '    <button', '      class="long"', ' ❯ tests/a.test.ts:4:3', '     4|   expect(1).toBe(2)'].join('\n')
    expect(whatFailed(out)).toEqual([' FAIL  tests/a.test.ts > adds', 'AssertionError: expected 1 to be 2', '- Expected'])
  })
  it('stays short, and says how much more there is', () => {
    const said = whatFailed(Array.from({ length: 90 }, (_, at) => `src/a.ts(${at},1): error TS1`).join('\n'), 10)
    expect(said).toHaveLength(11)
    expect(said[10]).toBe('… 80 more lines')
  })
})

describe('a sheet of pictures', () => {
  it('puts three pages or five phones in a row, and nothing on another', () => {
    const page = { width: 1440, height: 900 }
    const phone = { width: 390, height: 844 }
    const { places, width } = sheetPlaces([page, page, page, page, phone, phone, phone, phone, phone])
    expect(places.slice(0, 3).map((one: { y: number }) => one.y)).toEqual([0, 0, 0])
    expect(places[3].y).toBeGreaterThan(300)
    for (const one of places) expect(one.x + one.w).toBeLessThanOrEqual(width)
  })
})
