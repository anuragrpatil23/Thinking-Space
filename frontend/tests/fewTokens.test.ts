import { describe, expect, it } from 'vitest'
// @ts-expect-error plain ES module script, no type declarations
import { findInKit, readKit } from '../scripts/kit-find.mjs'
// @ts-expect-error plain ES module script, no type declarations
import { whatFailed } from '../scripts/what-failed.mjs'
// @ts-expect-error plain ES module script, no type declarations
import { sheetPlaces } from '../scripts/look/sheet.mjs'
// @ts-expect-error plain ES module script, no type declarations
import { countSpent } from '../scripts/spent.mjs'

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

describe('what a session spent', () => {
  it('counts an answer written on two lines once, and a result in every turn after it', () => {
    const usage = { input_tokens: 10, cache_creation_input_tokens: 100, cache_read_input_tokens: 1000, output_tokens: 20 }
    const answer = (id: string, content: object[]) => JSON.stringify({ type: 'assistant', message: { id, usage, content } })
    const spent = countSpent([
      answer('one', [{ type: 'text', text: 'Looking' }]),
      answer('one', [{ type: 'tool_use', id: 'call', name: 'Read', input: { file_path: 'a.ts' } }]),
      JSON.stringify({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'call', content: 'x'.repeat(3600) }] } }),
      'half a li',
      answer('two', []),
    ])
    expect(spent).toMatchObject({ turns: 2, fresh: 20, kept: 200, cached: 2000, written: 40, start: 1110, weight: 670 })
    expect(spent.results).toEqual([{ call: 'Read a.ts', tokens: 1000, pictures: 0, turn: 1, carried: 1100 }])
  })
})
