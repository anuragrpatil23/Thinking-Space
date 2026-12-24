import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { highlightTree } from '@lezer/highlight'
import { StandardSQL } from '@codemirror/lang-sql'
import { describe, expect, it } from 'vitest'
import { appCss } from './appCss'
import { EDITOR_SYNTAX_COLOURS_BLOCK } from '@/components/lego_blocks/units/editorSyntaxColoursBlock'

const read = (path: string) => readFileSync(join(__dirname, '../src', path), 'utf-8')

describe('the SQL box in dark mode', () => {
  it('colours keywords, strings and numbers from tokens that light and dark both set', () => {
    const sql = "SELECT 12 FROM notes WHERE a = 'x' -- why"
    const coloured: string[] = []
    highlightTree(StandardSQL.language.parser.parse(sql), EDITOR_SYNTAX_COLOURS_BLOCK, (from, to) => coloured.push(sql.slice(from, to)))
    expect(coloured).toEqual(['SELECT', '12', 'FROM', 'WHERE', "'x'", '-- why'])

    const css = appCss()
    const names = [...new Set([...EDITOR_SYNTAX_COLOURS_BLOCK.module!.getRules().matchAll(/--ltm-hl-\w+/g)].map(match => match[0]))]
    expect(names).toContain('--ltm-hl-keyword')
    for (const name of names) expect(css.split(`${name}:`).length - 1, name).toBe(2)
  })

  it('draws the caret and selection every writing surface shares', () => {
    const surface = read('components/lego_blocks/units/ui/SqlQueryFieldSurfaceBlock.tsx')
    expect(surface).toContain('...EDITOR_GLIDE_CARET_THEME_SPEC_BLOCK')
    expect(surface).toContain('...EDITOR_SELECTION_THEME_SPEC_BLOCK')
    expect(surface).not.toContain('defaultHighlightStyle')
  })
})
