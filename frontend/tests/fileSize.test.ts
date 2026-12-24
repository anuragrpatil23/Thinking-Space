import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
// @ts-expect-error plain ES module script, no type declarations
import { BASELINE, compareFileSizes, compareFunctionSizes, countLongFiles, countLongFunctions, followMoves, FUNCTION_BASELINE, FUNCTION_LIMIT, LIMIT, longFunctionsIn } from '../scripts/file-size.mjs'
// @ts-expect-error plain ES module script, no type declarations
import { lowered } from '../scripts/lower-baseline.mjs'

// Files over 1,000 lines and functions over 150 may shrink but not grow, and no other may pass that.
// Contract: docs/contracts/CODE-ARCHITECTURE.md, "File Size".

const grew = compareFileSizes(countLongFiles(), JSON.parse(readFileSync(BASELINE, 'utf-8')))

describe('counts that may only go down', () => {
  it('takes what is lower or gone, and never what is higher or new', () => {
    expect(lowered({ 'a.ts': 1100, 'b.ts': 1500, 'new.ts': 1200 }, { 'a.ts': 1300, 'b.ts': 1400, 'gone.ts': 1250 })).toEqual({ 'a.ts': 1100, 'b.ts': 1400 })
    expect(lowered({ 'a.tsx': { grey: 1, hex: 4 }, 'b.tsx': { hex: 1 } }, { 'a.tsx': { grey: 3, hex: 2, capitals: 1 }, 'b.tsx': { grey: 2 } })).toEqual({ 'a.tsx': { grey: 1, hex: 2 } })
  })
})

describe('file size', () => {
  it('no long file grew, and none became long', () => {
    expect(
      grew,
      `Too long:\n  ${grew.join('\n  ')}\nMove a part with one job into its own file: a hook, a block or an orchestrator (docs/contracts/CODE-ARCHITECTURE.md). Do not raise the number in tests/fileSizeBaseline.json.`,
    ).toEqual([])
  })

  it('counts the source folders and leaves out folders most checkouts do not have', () => {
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
      put('scripts/run.mjs', LIMIT + 2)
      expect(countLongFiles(base)).toHaveProperty(['scripts/run.mjs'], LIMIT + 2)
      // The private repository's own count: that folder as the root
      expect(countLongFiles(join(base, 'src/personal_extension/thinkingspace-personal'), LIMIT, ['.'])).toEqual({ 'private.ts': LIMIT + 1 })
    } finally {
      rmSync(base, { recursive: true, force: true })
    }
  })

  it('says which file, its count and what to do', () => {
    expect(compareFileSizes({ 'src/a.ts': 1200, 'src/new.ts': 1001, 'src/c.ts': 1100 }, { 'src/a.ts': 1150, 'src/c.ts': 1300, 'src/gone.ts': 1400 })).toEqual([
      'src/a.ts has 1200 lines and may have 1150. Move 50 or more out of it.',
      'src/new.ts has 1001 lines; the limit is 1000. Split it.',
    ])
  })
})

describe('function size', () => {
  const body = (lines: number) => '  x()\n'.repeat(lines - 2)

  it('no long function grew, and none became long', () => {
    const long = compareFunctionSizes(countLongFunctions(), JSON.parse(readFileSync(FUNCTION_BASELINE, 'utf-8')))
    expect(
      long,
      `Too long:\n  ${long.join('\n  ')}\nGive a part with its own state or its own job its own hook, block or function (docs/contracts/CODE-ARCHITECTURE.md, "File Size"). Do not raise the number in tests/functionSizeBaseline.json.`,
    ).toEqual([])
  })

  it('names a function as a reader would, and counts one inside another with the outer one', () => {
    const over = FUNCTION_LIMIT + 1
    const text = [
      `/** Words above are not counted. */\nexport function plain() {\n${body(over)}}`,
      `function atTheLimit() {\n${body(FUNCTION_LIMIT)}}`,
      `export const Card = memo(forwardRef((props) => {\n${body(over)}}))`,
      `class Store {\n  save() {\n${body(over)}}\n}`,
      `function outer() {\n  const inner = () => {\n${body(over)}}\n}`,
      `const table = { open: () => {\n${body(over)}} }`,
    ].join('\n')
    expect(longFunctionsIn('a.tsx', text)).toEqual({
      'a.tsx › plain': over,
      'a.tsx › Card': over,
      'a.tsx › Store.save': over,
      'a.tsx › outer': over + 2,
      'a.tsx › open': over,
    })
  })

  it('lets a long function move to another file, but not grow on the way', () => {
    const before = { 'a.ts › load': 300, 'a.ts › stay': 200 }
    expect(followMoves({ 'b.ts › load': 290, 'a.ts › stay': 200 }, before)).toEqual({ 'b.ts › load': 300, 'a.ts › stay': 200 })
    expect(compareFunctionSizes({ 'b.ts › load': 290, 'a.ts › stay': 200 }, before)).toEqual([])
    expect(compareFunctionSizes({ 'b.ts › load': 310, 'c.ts › extra': 151 }, before)).toEqual([
      'b.ts › load has 310 lines and may have 300. Move 10 or more out of it.',
      'c.ts › extra has 151 lines; the limit for a function is 150. Split it.',
    ])
    // A second one of that name is new, not moved.
    expect(compareFunctionSizes({ 'a.ts › load': 300, 'b.ts › load': 200, 'a.ts › stay': 200 }, before)).toHaveLength(1)
  })
})
