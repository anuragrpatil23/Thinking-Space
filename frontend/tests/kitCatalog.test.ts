import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// The kit is only useful if an agent can find what is in it. This keeps the
// catalogue (docs/personal-tabs/KIT.md) and the kit's exports the same list:
// a piece cannot be exported without being described, or described without
// existing.

const kitSource = readFileSync(join(__dirname, '../src/components/kit/index.ts'), 'utf-8')
const catalogue = readFileSync(join(__dirname, '../../docs/personal-tabs/KIT.md'), 'utf-8')

function exportedNames(source: string): string[] {
  const names: string[] = []
  for (const block of source.matchAll(/export\s*\{([^}]*)\}/g)) {
    for (const part of block[1].split(',')) {
      const item = part.trim().replace(/^type\s+/, '')
      if (!item) continue
      const renamed = /\sas\s+(\w+)$/.exec(item)
      names.push(renamed ? renamed[1] : item)
    }
  }
  for (const star of source.matchAll(/export\s+\*\s+as\s+(\w+)/g)) names.push(star[1])
  for (const single of source.matchAll(/export\s+type\s*\{([^}]*)\}/g)) {
    for (const part of single[1].split(',')) if (part.trim()) names.push(part.trim())
  }
  return [...new Set(names)]
}

describe('kit catalogue', () => {
  const names = exportedNames(kitSource)
  // Every word written in code type anywhere in the catalogue: `DataTableColumnBlock[]` counts.
  // A pattern such as `…TabOrch` is a naming rule, not a piece, and is skipped.
  const described = new Set(
    [...catalogue.matchAll(/`([^`\n]+)`/g)].flatMap(span => [...span[1].replace(/…\w+/g, '').matchAll(/[A-Za-z]\w+/g)].map(word => word[0])),
  )

  it('finds the kit exports', () => {
    expect(names.length).toBeGreaterThan(80)
    expect(names).toContain('TabPageBlock')
    expect(names).toContain('MonthStripBlock')
  })

  it('describes every piece the kit exports', () => {
    expect(names.filter(name => !described.has(name))).toEqual([])
  })

  it('keeps every table whole: each row has as many cells as its heading', () => {
    // A row pasted into the middle of another once hid three pieces from whoever looked for them.
    const cells = (line: string) => line.replace(/`[^`]*`/g, 'code').replace(/\\\|/g, '').split('|').length
    let heading = 0
    const broken = catalogue.split('\n').flatMap((line, index) => {
      if (!line.startsWith('|')) { heading = 0; return [] }
      heading ||= cells(line)
      return cells(line) === heading ? [] : [`line ${index + 1}: ${line.slice(0, 80)}`]
    })
    expect(broken).toEqual([])
  })

  it('is what the tab check sends people to: every piece it names is in the kit', () => {
    const script = readFileSync(join(__dirname, '../scripts/personal-tabs-check.mjs'), 'utf-8')
    // The advice only: what follows "function listFiles" is the checking itself.
    const named = script.slice(script.indexOf('const HAND_BUILT'), script.indexOf('function listFiles')).match(/\b[A-Za-z]\w+(?:Block|Orch)\b/g) ?? []
    expect(named.length).toBeGreaterThan(20)
    expect([...new Set(named)].filter(name => !names.includes(name))).toEqual([])
  })

  it('describes no piece that the kit does not export', () => {
    const suffixed = [...described].filter(name => /(Block|Orch)$/.test(name) && !name.startsWith('TAB_'))
    expect(suffixed.filter(name => !names.includes(name))).toEqual([])
  })
})
