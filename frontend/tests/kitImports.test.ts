import { describe, expect, it } from 'vitest'
// @ts-expect-error plain ES module script, no type declarations
import { rewriteKitImports } from '../scripts/kit-imports.mjs'
// @ts-expect-error plain ES module script, no type declarations
import { kitOfNames } from '../scripts/kit-names.mjs'

// `npm run kit:imports`: a folder's imports from the kit, rewritten to the five kits by name.

const kitOf = kitOfNames() as Map<string, string>
const rewrite = (...lines: string[]) => rewriteKitImports(lines.join('\n'), kitOf) as { text: string; byHand: number[] }

/** What it makes, and that a second run leaves it alone. */
function becomes(before: string[], after: string[]) {
  const { text, byHand } = rewrite(...before)
  expect(text.split('\n')).toEqual(after)
  expect(byHand).toEqual([])
  expect(rewriteKitImports(text, kitOf)).toEqual({ text, byHand: [] })
}

describe('imports from the kit', () => {
  it('get one line for each kit, in their order, and nothing around them moves', () => {
    becomes([
      '// What this page is for.',
      "import { useState } from 'react'",
      "import { useTabRecordsBlock, TabPageBlock, askTabAiOrch, DataTableBlock } from '@/components/kit' // the kit",
      "import { own } from './ownBlock'",
    ], [
      '// What this page is for.',
      "import { useState } from 'react'",
      "import { TabPageBlock, DataTableBlock } from '@/components/kit/UIKit'",
      "import { useTabRecordsBlock } from '@/components/kit/DataKit'",
      "import { askTabAiOrch } from '@/components/kit/AIKit' // the kit",
      "import { own } from './ownBlock'",
    ])
  })

  it('keep types as types, other names as they are called, and the file’s own punctuation', () => {
    becomes([
      'import type { TabRecordBlock, ToneBlock } from "@/components/kit";',
      'import { Button as Press, tabField, type DataTableColumnBlock } from "@/components/kit";',
      'const one = 1;',
    ], [
      'import { type ToneBlock, Button as Press, type DataTableColumnBlock } from "@/components/kit/UIKit";',
      'import { type TabRecordBlock, tabField } from "@/components/kit/DataKit";',
      'const one = 1;',
    ])
    becomes(["import { type TabRecordBlock, Button } from '@/components/kit'"], ["import { Button } from '@/components/kit/UIKit'", "import type { TabRecordBlock } from '@/components/kit/DataKit'"])
  })

  it('keep their comments with the name they were written for', () => {
    becomes([
      'import {',
      '  // the frame',
      '  TabPageBlock, // one for each view',
      '  tabField,',
      '  /* asks nobody else */',
      '  askTabAiOrch,',
      '  // the last word',
      "} from '@/components/kit'",
    ], [
      'import {',
      '  // the frame',
      '  TabPageBlock, // one for each view',
      "} from '@/components/kit/UIKit'",
      "import { tabField } from '@/components/kit/DataKit'",
      'import {',
      '  /* asks nobody else */',
      '  askTabAiOrch, // the last word',
      "} from '@/components/kit/AIKit'",
    ])
  })

  it('come together when a file has more than one, and move when a name stands in the wrong kit', () => {
    becomes([
      "import { Button } from '@/components/kit/UIKit'",
      "import { helper } from './helperBlock'",
      "import { Button, tabField, type ToneBlock } from '@/components/kit/UIKit'",
      'const one = 1',
    ], [
      "import { Button, type ToneBlock } from '@/components/kit/UIKit'",
      "import { tabField } from '@/components/kit/DataKit'",
      "import { helper } from './helperBlock'",
      'const one = 1',
    ])
  })

  it('wrap when they are long in a file that wraps them, and lose no name', () => {
    const names = [...kitOf].filter(([, kit]) => kit === 'UIKit').map(([name]) => name).slice(0, 40)
    expect(rewrite(`import { ${names.join(', ')} } from '@/components/kit'`).text).toBe(`import { ${names.join(', ')} } from '@/components/kit/UIKit'`)
    const { text } = rewrite(`import {\n${names.join(',\n')}\n} from '@/components/kit'`)
    expect(text.split('\n').every(line => line.length <= 160)).toBe(true)
    expect(text.match(/\w+(?=[, ]|,$)/gm)?.filter(word => names.includes(word))).toEqual(names)
    expect(rewriteKitImports(text, kitOf).text).toBe(text)
  })

  it('that it cannot rewrite are named and left as they are', () => {
    const lines = ["import * as kit from '@/components/kit'", "vi.mock('@/components/kit', () => ({}))", "const later = import('@/components/kit')", "import type { A } from '@/components/kit/engine'"]
    expect(rewrite(...lines)).toEqual({ text: lines.join('\n'), byHand: [1, 2, 3] })
    const unknown = rewrite("import { NoSuchPieceBlock, Button } from '@/components/kit'")
    expect(unknown.byHand).toEqual([1])
    expect(unknown.text.split('\n')).toEqual(["import { NoSuchPieceBlock } from '@/components/kit'", "import { Button } from '@/components/kit/UIKit'"])
  })
})
