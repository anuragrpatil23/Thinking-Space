import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'
// @ts-expect-error plain ES module script, no type declarations
import { KITS, kitOfNames } from '../scripts/kit-names.mjs'

// The kit is only useful if an agent can find what is in it. This keeps the
// catalogue (a page for each kit in docs/personal-tabs/kit/, and KIT.md, the map
// to them) and the kit's exports the same list:
// a piece cannot be exported without being described, or described without
// existing.

const SRC = join(__dirname, '../src')
const kitText = (kit: string) => readFileSync(join(SRC, `components/kit/${kit}.ts`), 'utf-8')
/** Each piece and the one kit that has it; reading it fails when two do. */
const kitOf = kitOfNames() as Map<string, string>
const DOCS = join(__dirname, '../../docs/personal-tabs')
const map = readFileSync(join(DOCS, 'KIT.md'), 'utf-8')
const pages = readdirSync(join(DOCS, 'kit')).filter(name => name.endsWith('.md')).map(name => ({ name: `kit/${name}`, text: readFileSync(join(DOCS, 'kit', name), 'utf-8') }))

// Every word written in code type anywhere in a page: `DataTableColumnBlock[]` counts.
// A pattern such as `…TabOrch` is a naming rule, not a piece, and is skipped.
const wordsIn = (text: string) => new Set(
  [...text.matchAll(/`([^`\n]+)`/g)].flatMap(span => [...span[1].replace(/…\w+/g, '').matchAll(/[A-Za-z]\w+/g)].map(word => word[0])),
)

describe('kit catalogue', () => {
  const names = [...kitOf.keys()]
  // The pages alone: the map names a piece without saying what it is.
  const described = wordsIn(pages.map(page => page.text).join('\n'))

  it('finds the kit exports', () => {
    expect(names.length).toBeGreaterThan(80)
    expect(names).toContain('TabPageBlock')
    expect(names).toContain('MonthStripBlock')
  })

  it('describes every piece on a page of the kit that has it', () => {
    // uikit-pages.md, uikit-tables.md and uikit-boards.md are UIKit's; datakit.md is DataKit's.
    const words = new Map((KITS as string[]).map(kit => [kit, wordsIn(pages.filter(page => page.name.startsWith(`kit/${kit.toLowerCase()}`)).map(page => page.text).join('\n'))]))
    expect(names.filter(name => !words.get(kitOf.get(name)!)!.has(name)).map(name => `${name} (${kitOf.get(name)})`)).toEqual([])
  })

  it('says in the map which kit to import from: a piece stands under its kit, or its row names the kit', () => {
    let kit = ''
    const astray = map.slice(0, map.indexOf('## Adding a piece')).split('\n').flatMap((line) => {
      kit = /^### (\w+Kit)/.exec(line)?.[1] ?? kit
      return line.startsWith('|') && kit ? [...wordsIn(line)].filter(name => kitOf.has(name) && kitOf.get(name) !== kit && !line.includes(kitOf.get(name)!)) : []
    })
    expect(astray).toEqual([])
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

  it('has files that only hand pieces on: the build leaves out what nobody uses of them (vite.config.ts)', () => {
    const code = (kit: string) => kitText(kit).replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')
    const rest = (KITS as string[]).map(kit => code(kit).replace(/export (?:type )?(?:\{[^}]*\}|\* as \w+) from '[^']+';?/g, '').trim())
    expect(rest).toEqual(KITS.map(() => ''))
    // The first address: all five, and no piece of its own.
    expect(code('index').trim().split('\n')).toEqual((KITS as string[]).map(kit => `export * from './${kit}'`))
  })

  it('has pieces that import no kit, so that taking one kit does not load another', () => {
    const files = readdirSync(SRC, { recursive: true, withFileTypes: true }).filter(entry => entry.isFile() && /\.tsx?$/.test(entry.name)).map(entry => join(entry.parentPath, entry.name))
    const app = files.filter(file => !/^(?:personal_extension|components\/kit)\//.test(relative(SRC, file)))
    expect(app.length).toBeGreaterThan(500)
    const importing = app.filter(file => /^(?!\s*(?:\/\/|\*)).*(?:from|import\()\s*['"][^'"]*components\/kit(?:['"/])/m.test(readFileSync(file, 'utf-8')))
    expect(importing.map(file => relative(SRC, file))).toEqual([])
    expect((KITS as string[]).filter(kit => /^export .*from '(?:\.|@\/components\/kit)/m.test(kitText(kit)))).toEqual([])
  })
})
