import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
// @ts-expect-error plain ES module script, no type declarations
import { takenPastKit } from '../scripts/kit-past.mjs'

// What a private workspace takes from the app past the kit is counted, and may only go down.
// Contract: docs/contracts/CODE-ARCHITECTURE.md, "Past the Kit".

let src: string
let root: string
const put = (path: string, text: string) => {
  mkdirSync(join(src, path, '..'), { recursive: true })
  writeFileSync(join(src, path), text)
}

beforeEach(() => {
  src = mkdtempSync(join(tmpdir(), 'kit-past-'))
  root = join(src, 'personal/mine')
  put('kit/UIKit.ts', "export { ButtonBlock, type ToneBlock } from '@/components/ButtonBlock'\n")
})
afterEach(() => rmSync(src, { recursive: true, force: true }))

describe('imports past the kit', () => {
  it('counts a file and a module once, however it is written, and names what the kit has', () => {
    put('personal/mine/page.tsx', [
      "import { useState } from 'react'",
      "import { ButtonBlock } from '@/components/ButtonBlock'",
      "import type { ToneBlock } from '../../components/ButtonBlock'",
      "// import { Old } from '@/components/OldBlock'",
      "const Later = () => import('@/components/ChartBlock')",
      "let kept: import('@/services/keptBlock').Kept",
      "export { helper } from '@/services/helperBlock'",
    ].join('\n'))
    expect(takenPastKit(root, src)).toEqual([
      { file: 'page.tsx', module: 'components/ButtonBlock', inKit: ['ButtonBlock', 'ToneBlock'] },
      { file: 'page.tsx', module: 'components/ChartBlock', inKit: [] },
      { file: 'page.tsx', module: 'services/keptBlock', inKit: [] },
      { file: 'page.tsx', module: 'services/helperBlock', inKit: [] },
    ])
  })

  it('leaves out the kit, the workspace’s own files, its tabs and its tests', () => {
    const past = "import { x } from '@/services/xBlock'\n"
    put('personal/mine/fine.ts', "import { a } from '@/kit'\nimport { e } from '@/kit/UIKit'\nimport type { b } from '@/kit/engine'\nimport { f } from '@/components/kit/UIKit'\nimport { g } from '@/components/kit'\nimport { c } from './own'\nimport { d } from '@/personal/mine/own'\n")
    put('personal/mine/tabs/log/tab.tsx', past)
    put('personal/mine/tests/one.ts', past)
    put('personal/mine/two.test.ts', past)
    expect(takenPastKit(root, src)).toEqual([])
    put('personal/mine/pages/tabs/real.ts', past)
    expect(takenPastKit(root, src)).toHaveLength(1)
  })

  it('fails above the saved count, saves a lower one by itself, and never a higher one', () => {
    const baseline = join(src, 'baseline.json')
    // Against the app's own src: only the workspace is made up.
    const run = (...args: string[]) => {
      try {
        execFileSync('node', [join(__dirname, '../scripts/kit-past.mjs'), '--root', root, '--baseline', baseline, ...args], { stdio: 'pipe' })
        return ''
      } catch (error) {
        return String((error as { stderr: unknown }).stderr)
      }
    }
    put('personal/mine/a.ts', "import { x } from '@/services/xBlock'\n")
    expect(run('--check')).toContain('There is no saved count')
    expect(run('--write')).toBe('')
    expect(run('--check')).toBe('')
    put('personal/mine/b.ts', "import { x } from '@/services/xBlock'\n")
    expect(run('--check')).toContain('2 imports go past the kit, and 1 may.')
    expect(run('--write')).toContain('Not saved')
    expect(JSON.parse(readFileSync(baseline, 'utf-8'))).toEqual({ pastTheKit: 1 })
    rmSync(join(root, 'a.ts'))
    rmSync(join(root, 'b.ts'))
    put('personal/mine/c.ts', 'export const c = 1\n')
    expect(run('--check')).toBe('')
    expect(JSON.parse(readFileSync(baseline, 'utf-8'))).toEqual({ pastTheKit: 0 })
    put('personal/mine/d.ts', "import { x } from '@/services/xBlock'\n")
    expect(run('--check')).toContain('1 imports go past the kit, and 0 may.')
  })
})
