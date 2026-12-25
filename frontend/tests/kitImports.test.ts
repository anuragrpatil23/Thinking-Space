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
      "import { useTabRecordsBlock, TabPageBlock, askTabAiOrch, DataTableBlock } from '@/kit' // the kit",
      "import { own } from './ownBlock'",
    ], [
      '// What this page is for.',
      "import { useState } from 'react'",
      "import { TabPageBlock, DataTableBlock } from '@/kit/UIKit'",
      "import { useTabRecordsBlock } from '@/kit/DataKit'",
      "import { askTabAiOrch } from '@/kit/AIKit' // the kit",
      "import { own } from './ownBlock'",
    ])
  })

  it('keep the line endings of a Windows checkout', () => {
    const lines = ["import {", "  TabPageBlock, // the page", "  askTabAiOrch,", "} from '@/kit'", "const a = 1"]
    const { text } = rewriteKitImports(lines.join('\r\n'), kitOf) as { text: string }
    expect(text).toBe(rewrite(...lines).text.replace(/\n/g, '\r\n'))
  })

  it('keep types as types, other names as they are called, and the file’s own punctuation', () => {
    becomes([
      'import type { TabRecordBlock, ToneBlock } from "@/kit";',
      'import { Button as Press, tabField, type DataTableColumnBlock } from "@/kit";',
      'const one = 1;',
    ], [
      'import { type ToneBlock, Button as Press, type DataTableColumnBlock } from "@/kit/UIKit";',
      'import { type TabRecordBlock, tabField } from "@/kit/DataKit";',
      'const one = 1;',
    ])
    becomes(["import { type TabRecordBlock, Button } from '@/kit'"], ["import { Button } from '@/kit/UIKit'", "import type { TabRecordBlock } from '@/kit/DataKit'"])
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
      "} from '@/kit'",
    ], [
      'import {',
      '  // the frame',
      '  TabPageBlock, // one for each view',
      "} from '@/kit/UIKit'",
      "import { tabField } from '@/kit/DataKit'",
      'import {',
      '  /* asks nobody else */',
      '  askTabAiOrch, // the last word',
      "} from '@/kit/AIKit'",
    ])
  })

  it('come together when a file has more than one, and move when a name stands in the wrong kit', () => {
    becomes([
      "import { Button } from '@/kit/UIKit'",
      "import { helper } from './helperBlock'",
      "import { Button, tabField, type ToneBlock } from '@/kit/UIKit'",
      'const one = 1',
    ], [
      "import { Button, type ToneBlock } from '@/kit/UIKit'",
      "import { tabField } from '@/kit/DataKit'",
      "import { helper } from './helperBlock'",
      'const one = 1',
    ])
  })

  it('wrap when they are long in a file that wraps them, and lose no name', () => {
    const names = [...kitOf].filter(([, kit]) => kit === 'UIKit').map(([name]) => name).slice(0, 40)
    expect(rewrite(`import { ${names.join(', ')} } from '@/kit'`).text).toBe(`import { ${names.join(', ')} } from '@/kit/UIKit'`)
    const { text } = rewrite(`import {\n${names.join(',\n')}\n} from '@/kit'`)
    expect(text.split('\n').every(line => line.length <= 160)).toBe(true)
    expect(text.match(/\w+(?=[, ]|,$)/gm)?.filter(word => names.includes(word))).toEqual(names)
    expect(rewriteKitImports(text, kitOf).text).toBe(text)
  })

  it('leave the first address wherever it is written, and a protected file as it is', () => {
    becomes([
      "import { tabField, Button } from '@/components/kit'",
      "import type { A } from '@/components/kit/engine'",
      "vi.mock('@/components/kit/UIKit', () => ({})) // '@/components/kitchen' is another place",
    ], [
      "import { Button } from '@/kit/UIKit'",
      "import { tabField } from '@/kit/DataKit'",
      "import type { A } from '@/kit/engine'",
      "vi.mock('@/kit/UIKit', () => ({})) // '@/components/kitchen' is another place",
    ])
    const guarded = "// ⚠ SECURITY-CRITICAL: a login.\nimport type { A } from '@/components/kit/engine'"
    expect(rewrite(guarded)).toEqual({ text: guarded, byHand: [2] })
  })

  it('that it cannot rewrite are named and left as they are', () => {
    const lines = ["import * as kit from '@/kit'", "vi.mock('@/kit', () => ({}))", "const later = import('@/kit')", "import type { A } from '@/kit/engine'"]
    expect(rewrite(...lines)).toEqual({ text: lines.join('\n'), byHand: [1, 2, 3] })
    const unknown = rewrite("import { NoSuchPieceBlock, Button } from '@/kit'")
    expect(unknown.byHand).toEqual([1])
    expect(unknown.text.split('\n')).toEqual(["import { NoSuchPieceBlock } from '@/kit'", "import { Button } from '@/kit/UIKit'"])
  })
})
