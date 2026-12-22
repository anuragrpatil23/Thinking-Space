import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { usableEntries, type WeightEntry } from '../weightLogBlock'

// How a tab tests its own code (docs/personal-tabs/TESTS.md). A tab's tests/
// folder runs under `npm test`; it may import the tab's files, the kit,
// vitest, and Node's fs and path.

const row = (id: string, day: string | null, kg: number | null): WeightEntry => ({ id, day, kg, note: '' }) as WeightEntry

describe('usableEntries', () => {
  it('keeps rows with a day and a number, oldest first', () => {
    const rows = [row('a', '2026-12-02', 70.1), row('b', null, 70), row('c', '2026-12-01', 70.5), row('d', '2026-12-03', null)]
    expect(usableEntries(rows).map(entry => entry.id)).toEqual(['c', 'a'])
  })
})

// A test that needs the person's real files reads them from TAB_FIXTURES_DIR,
// under a folder named for the tab. They are never in a repository. Without
// them the test is skipped, and says so; it never fails.
const fixtures = process.env.TAB_FIXTURES_DIR
const realLog = fixtures ? join(fixtures, 'starter-daily-log', 'weight.csv') : null
const haveRealLog = realLog !== null && existsSync(realLog)
if (!haveRealLog) console.info(`[starter-daily-log] skipped the real-log test: ${fixtures ? `no ${realLog}` : 'TAB_FIXTURES_DIR is not set'}`)

describe.skipIf(!haveRealLog)('a real weight log', () => {
  it('has a day and a number on every line', () => {
    const lines = readFileSync(realLog!, 'utf-8').trim().split('\n').slice(1)
    for (const line of lines) expect(line).toMatch(/^[^,]+,\d{4}-\d{2}-\d{2},\d+(\.\d+)?,/)
  })
})
