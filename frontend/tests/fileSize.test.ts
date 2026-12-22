import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
// @ts-expect-error plain ES module script, no type declarations
import { BASELINE, compareFileSizes, countLongFiles, LIMIT } from '../scripts/file-size.mjs'

// Files over 1,000 lines may shrink but not grow, and no other file may pass that.
// Contract: docs/contracts/CODE-ARCHITECTURE.md, "File Size".

const { grew, shrank } = compareFileSizes(countLongFiles(), JSON.parse(readFileSync(BASELINE, 'utf-8')))

describe('file size', () => {
  it('no long file grew, and none became long', () => {
    expect(
      grew,
      `Too long:\n  ${grew.join('\n  ')}\nMove a part with one job into its own file: a hook, a block or an orchestrator (docs/contracts/CODE-ARCHITECTURE.md). Do not raise the number in tests/fileSizeBaseline.json.`,
    ).toEqual([])
  })

  it('keeps the baseline tight', () => {
    expect(
      shrank,
      `Shorter than before. Good: run \`npm run size:tighten\` in frontend/ and commit tests/fileSizeBaseline.json.\n  ${shrank.join('\n  ')}`,
    ).toEqual([])
  })

  it('counts both source folders and leaves out folders most checkouts do not have', () => {
    const base = mkdtempSync(join(tmpdir(), 'file-size-'))
    try {
      const put = (path: string, lines: number) => {
        mkdirSync(join(base, path, '..'), { recursive: true })
        writeFileSync(join(base, path), 'x\n'.repeat(lines))
      }
      put('src/long.ts', LIMIT + 1)
      put('src/at-the-limit.ts', LIMIT)
      put('src/personal_extension/thinkingspace-personal/private.ts', LIMIT + 1)
      expect(countLongFiles(base)).toEqual({ 'src/long.ts': LIMIT + 1 })
      put('electron/src/index.ts', LIMIT + 5)
      expect(countLongFiles(base)).toEqual({ 'src/long.ts': LIMIT + 1, 'electron/src/index.ts': LIMIT + 5 })
      // The private repository's own count: that folder as the root
      expect(countLongFiles(join(base, 'src/personal_extension/thinkingspace-personal'), LIMIT, ['.'])).toEqual({ 'private.ts': LIMIT + 1 })
    } finally {
      rmSync(base, { recursive: true, force: true })
    }
  })

  it('says which file, its count and what to do', () => {
    expect(compareFileSizes({ 'src/a.ts': 1200, 'src/new.ts': 1001, 'src/c.ts': 1100 }, { 'src/a.ts': 1150, 'src/c.ts': 1300, 'src/gone.ts': 1400 })).toEqual({
      grew: [
        'src/a.ts has 1200 lines and may have 1150. Move 50 or more out of it.',
        'src/new.ts has 1001 lines; the limit is 1000. Split it.',
      ],
      shrank: [
        'src/c.ts has 1100 lines, down from 1300.',
        'src/gone.ts is no longer over 1000 lines (it had 1400).',
      ],
    })
  })
})
