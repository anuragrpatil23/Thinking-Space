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

  it('describes no piece that the kit does not export', () => {
    const suffixed = [...described].filter(name => /(Block|Orch)$/.test(name) && !name.startsWith('TAB_'))
    expect(suffixed.filter(name => !names.includes(name))).toEqual([])
  })
})
