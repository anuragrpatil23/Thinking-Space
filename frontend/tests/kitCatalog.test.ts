import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// The kit is only useful if an agent can find what is in it. This keeps the
// catalogue (a page for each kit in docs/personal-tabs/kit/, and KIT.md, the map
// to them) and the kit's exports the same list:
// a piece cannot be exported without being described, or described without
// existing.

const kitSource = readFileSync(join(__dirname, '../src/components/kit/index.ts'), 'utf-8')
const DOCS = join(__dirname, '../../docs/personal-tabs')
const map = readFileSync(join(DOCS, 'KIT.md'), 'utf-8')
const pages = readdirSync(join(DOCS, 'kit')).filter(name => name.endsWith('.md')).map(name => ({ name: `kit/${name}`, text: readFileSync(join(DOCS, 'kit', name), 'utf-8') }))

// Every word written in code type anywhere in a page: `DataTableColumnBlock[]` counts.
// A pattern such as `…TabOrch` is a naming rule, not a piece, and is skipped.
const wordsIn = (text: string) => new Set(
  [...text.matchAll(/`([^`\n]+)`/g)].flatMap(span => [...span[1].replace(/…\w+/g, '').matchAll(/[A-Za-z]\w+/g)].map(word => word[0])),
)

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
  // The pages alone: the map names a piece without saying what it is.
  const described = wordsIn(pages.map(page => page.text).join('\n'))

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
    const broken = [{ name: 'KIT.md', text: map }, ...pages].flatMap(({ name, text }) => text.split('\n').flatMap((line, index) => {
      if (!line.startsWith('|')) { heading = 0; return [] }
      heading ||= cells(line)
      return cells(line) === heading ? [] : [`${name} line ${index + 1}: ${line.slice(0, 80)}`]
    }))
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
    const suffixed = [...described, ...wordsIn(map)].filter(name => /(Block|Orch)$/.test(name) && !name.startsWith('TAB_'))
    expect(suffixed.filter(name => !names.includes(name))).toEqual([])
  })

  it('has a page for everything the map sends people to, and describes a piece on one page only', () => {
    expect(pages.filter(page => !map.includes(`](${page.name})`)).map(page => page.name)).toEqual([])
    // A piece's row begins with its name; described twice, the two soon say different things.
    const homes = new Map<string, string[]>()
    for (const { name, text } of pages) {
      for (const line of text.split('\n').filter(row => row.startsWith('| `'))) {
        for (const piece of wordsIn(line.split(' | ')[0])) if (names.includes(piece)) homes.set(piece, [...(homes.get(piece) ?? []), name])
      }
    }
    expect([...homes].filter(([, where]) => new Set(where).size > 1)).toEqual([])
  })

  it('has an index that only hands pieces on: the build leaves out what it hands on and nobody uses (vite.config.ts)', () => {
    const index = readFileSync(join(__dirname, '../src/components/kit/index.ts'), 'utf-8')
    const rest = index.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '').replace(/export (?:type )?(?:\{[^}]*\}|\* as \w+) from '[^']+';?/g, '')
    expect(rest.trim()).toBe('')
  })
})
