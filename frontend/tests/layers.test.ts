import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
// @ts-expect-error plain ES module script, no type declarations
import { explainFault, findLayerFaults, LAYERS_BASELINE, newFaults } from '../scripts/layers.mjs'

// The folder a file is in says what it may rest on. Contract: docs/contracts/CODE-ARCHITECTURE.md, "Layers".

describe('layers', () => {
  it('no file imports upward, needs a circle, or only hands on another, beyond the ones listed', () => {
    const fresh: string[] = newFaults(findLayerFaults(), JSON.parse(readFileSync(LAYERS_BASELINE, 'utf-8')))
    expect(fresh, `${fresh.map(explainFault).join('\n')}\nDo not add a line to tests/layersBaseline.json.`).toEqual([])
  })

  it('finds each kind, and lets alone what is allowed', () => {
    const src = mkdtempSync(join(tmpdir(), 'layers-'))
    try {
      const put = (path: string, text: string) => {
        mkdirSync(join(src, path, '..'), { recursive: true })
        writeFileSync(join(src, path), text)
      }
      put('services/lego_blocks/units/lowBlock.ts', "import { high } from '../integrations/highBlock'\nexport const low = high\n")
      put('services/lego_blocks/integrations/highBlock.ts', 'export const high = 1\n')
      put('services/orchestrators/forwardOrch.ts', "import { high } from '@/services/lego_blocks/integrations/highBlock'\nexport { high }\n")
      put('components/lego_blocks/units/LaterBlock.tsx', "// import('@/pages/InWords')\nexport const later = () => import('@/pages/Home')\n")
      put('pages/Home.tsx', "import '@/services/orchestrators/forwardOrch'\nexport const home = 1\n")
      put('pages/InWords.tsx', 'export const words = 1\n')
      // Allowed: a type from above, a type inside a list, a circle of types only, the kit, a file beside main
      put('services/lego_blocks/units/typesBlock.ts', "import type { High } from '../integrations/highBlock'\nimport { type Low } from '../integrations/highBlock'\nexport const x: High | Low = 1\n")
      put('kit/UIKit.ts', "export * from '@/services/lego_blocks/integrations/highBlock'\n")
      put('services/lego_blocks/units/besideMainBlock.ts', "export * from '../../../../electron/src/besideMainBlock'\n")
      put('lib/a.ts', "import { b } from './b'\nexport const a = b\n")
      put('lib/b.ts', "import { c } from './c'\nexport const b = c\n")
      put('lib/c.ts', "import { a } from './a'\nexport const c = () => a\n")
      expect(Object.keys(findLayerFaults(src)).sort()).toEqual([
        'circle: lib/a.ts, lib/b.ts, lib/c.ts',
        'components/lego_blocks/units/LaterBlock.tsx imports pages/Home.tsx',
        'services/lego_blocks/units/lowBlock.ts imports services/lego_blocks/integrations/highBlock.ts',
        'services/orchestrators/forwardOrch.ts only hands on',
      ])
    } finally {
      rmSync(src, { recursive: true, force: true })
    }
  })
})
