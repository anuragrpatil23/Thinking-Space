import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { slashPathBlock } from './helpers/slashPathBlock'
// @ts-expect-error plain ES module script, no type declarations
import { KITS, kitOfNames } from '../scripts/kit-names.mjs'
// @ts-expect-error plain ES module script, no type declarations
import { RENAMED } from '../scripts/personal-tabs-check.mjs'

// The kit is only useful if an agent can find what is in it. This keeps the
// catalogue (a page for each kit in docs/personal-tabs/kit/, and KIT.md, the map
// to them) and the kit's exports the same list:
// a piece cannot be exported without being described, or described without
// existing.

const SRC = join(__dirname, '../src')
/** With the line endings of a Mac, also in a Windows checkout. */
const textIn = (path: string) => readFileSync(path, 'utf-8').replace(/\r\n/g, '\n')
const kitText = (kit: string) => textIn(join(SRC, `kit/${kit}.ts`))
/** Each piece and the one kit that has it; reading it fails when two do. */
const kitOf = kitOfNames() as Map<string, string>
const DOCS = join(__dirname, '../../docs/personal-tabs')
const map = textIn(join(DOCS, 'KIT.md'))
const pages = readdirSync(join(DOCS, 'kit')).filter(name => name.endsWith('.md')).map(name => ({ name: `kit/${name}`, text: textIn(join(DOCS, 'kit', name)) }))

// Every word written in code type anywhere in a page: `DataTableColumnBlock[]` counts.
// A pattern such as `…TabOrch` is a naming rule, not a piece, and is skipped.
const wordsIn = (text: string) => new Set(
  [...text.matchAll(/`([^`\n]+)`/g)].flatMap(span => [...span[1].replace(/…\w+/g, '').matchAll(/[A-Za-z]\w+/g)].map(word => word[0])),
)

const PRIVATE = join(SRC, 'personal_extension/thinkingspace-personal')

/** At work in the app owner's own tabs and shown nowhere else. A checkout without them cannot see that, so it is written down. */
const USED_IN_A_PRIVATE_TAB = new Set(`
  BOARD_BADGE_GREEN_BLOCK BOARD_BADGE_RED_BLOCK BOARD_MARK_PINK_BLOCK useAppWorkAttentionBlock
  ConversationPostBlock ConversationTimeBlock ConversationWordsBlock
  DAY_VIEWS_BLOCK DayInViewLineBlock DayInViewTitleBlock DayLineBlock DayPartBlock DayTitleBlock DayViewSwitchBlock
  ChecksBlock MarkdownTableBlock MoonStillBlock NumberMarkBlock NumberedNameBlock OpeningPageBlock PagePanelBlock
  ProjectColorAreaBlock RecordPanelLeadBlock
  RecordPanelTextBlock SessionTimelineBlock TabbedCardBlock TableBarBlock
  centreOnBoardBlock chartStepBlock changeTabVaultTextOrch defineTabReadCacheBlock downloadTabFileOrch findTabVaultFileOrch loadLastOpenedFilesOrch
  putTopicInSectionOrch readSoFarSectionsOrch SCIENCE_CHOICE_UNDER_CLASS_BLOCK sittingAtBlock useLeftSessionTabsBlock useNamedSessionsBlock useOpenSessionsBlock useOpenTabBlock
  usePlanWeekBlock useReadVaultFileBlock useKeptTextBlock useSessionStateBlock useSessionsUnderBlock useWeekShareUsedBlock
`.trim().split(/\s+/))

const valuesOf = (kit: string) => [...kit.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '').matchAll(/export\s*\{([^}]*)\}/g)]
  .flatMap(list => list[1].split(',').map(part => part.trim()).filter(part => part && !part.startsWith('type ')).map(part => part.split(/\s+as\s+/).pop() as string))

/** Every name the files in these folders of src import, tests left out. */
function takenIn(folders: string[], leftOut = /^$/): Set<string> {
  const names = new Set<string>()
  const read = (file: string) => {
    if (!/\.tsx?$/.test(file) || /(?:^|\/)tests\/|\.test\./.test(slashPathBlock(SRC, file)) || leftOut.test(slashPathBlock(SRC, file))) return
    for (const [, single, list] of textIn(file).matchAll(/^import\s+(?:(\w+)\s*,?\s*)?(?:\{([^}]*)\})?\s*from/gm)) {
      if (single) names.add(single)
      for (const part of (list ?? '').split(',')) names.add(part.trim().split(/\s+as\s+/)[0])
    }
  }
  for (const folder of folders.map(name => join(SRC, name))) {
    if (statSync(folder).isDirectory()) for (const entry of readdirSync(folder, { recursive: true })) read(join(folder, String(entry)))
    else read(folder)
  }
  return names
}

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
    // Every uikit-….md is UIKit's; datakit.md is DataKit's.
    const words = new Map((KITS as string[]).map(kit => [kit, wordsIn(pages.filter(page => page.name.startsWith(`kit/${kit.toLowerCase()}`)).map(page => page.text).join('\n'))]))
    expect(names.filter(name => !words.get(kitOf.get(name)!)!.has(name)).map(name => `${name} (${kitOf.get(name)})`)).toEqual([])
  })

  it('says in the map which kit to import from: a piece stands under its kit, or its row names the kit', () => {
    let kit = ''
    const astray = map.split('\n').flatMap((line) => {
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
    const script = textIn(join(__dirname, '../scripts/personal-tabs-check.mjs'))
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
    // All five at once, and no piece of its own.
    expect(code('index').trim().split('\n')).toEqual((KITS as string[]).map(kit => `export * from './${kit}'`))
  })

  // People's own tabs import from the kit's first address, and cannot be seen from here.
  it('is handed on from its first address, all of it and nothing else', () => {
    const files = (folder: string) => readdirSync(join(SRC, folder)).sort()
    expect(files('components/kit')).toEqual(files('kit'))
    for (const file of files('components/kit')) {
      const address = file === 'index.ts' ? '@/kit' : `@/kit/${file.replace('.ts', '')}`
      const [said, handsOn, ...rest] = textIn(join(SRC, 'components/kit', file)).trim().split('\n')
      expect(said).toMatch(/^\/\/ /)
      expect([handsOn, ...rest]).toEqual([`export * from '${address}'`])
    }
  })

  it('gives the same pieces at both addresses', async () => {
    // `export *` hands on every name, and the very same thing, but for a default export: so the kit has none.
    // Read, not run: loading the whole kit takes as long as the machine is busy.
    for (const file of readdirSync(join(SRC, 'kit'))) expect(textIn(join(SRC, 'kit', file)), file).not.toMatch(/export default|\bas default\b|\bdefault\s*[,}]/)
    // The lightest one, run.
    const now = await import('@/kit/command') as Record<string, unknown>
    const first = await import('../src/components/kit/command') as Record<string, unknown>
    expect(Object.keys(now).length).toBeGreaterThan(3)
    expect(Object.keys(first).sort()).toEqual(Object.keys(now).sort())
    for (const name of Object.keys(now)) expect(first[name] === now[name], name).toBe(true)
  })

  it('has pieces that import no kit, so that taking one kit does not load another', () => {
    const files = readdirSync(SRC, { recursive: true, withFileTypes: true }).filter(entry => entry.isFile() && /\.tsx?$/.test(entry.name)).map(entry => join(entry.parentPath, entry.name))
    const app = files.filter(file => !/^(?:personal_extension|kit|components\/kit)\//.test(slashPathBlock(SRC, file)))
    expect(app.length).toBeGreaterThan(500)
    const importing = app.filter(file => /^(?!\s*(?:\/\/|\*)).*(?:from|import\()\s*['"](?:@|[^'"]*\/components|\.[^'"]*)\/kit(?:['"/])/m.test(textIn(file)))
    expect(importing.map(file => slashPathBlock(SRC, file))).toEqual([])
    expect((KITS as string[]).filter(kit => /^export .*from '(?:\.|@\/(?:components\/)?kit)/m.test(kitText(kit)))).toEqual([])
  })

  // A piece nobody has used is a promise. Shown in a starter or an example, or at work in the app, it
  // is proven; else its row says "Not yet proven", so that whoever picks it knows to try it first.
  it('has no piece that is neither in use nor marked "Not yet proven"', () => {
    const values = (KITS as string[]).flatMap(kit => valuesOf(kitText(kit)))
    const older = Object.keys(RENAMED)
    const tabs = takenIn(['personal_extension/example-tabs', 'personal_extension/reference-tabs'])
    const app = takenIn(readdirSync(SRC).filter(name => name !== 'personal_extension'), /^(?:components\/)?kit\//)
    const marked = new Set(pages.flatMap(page => page.text.split('\n').filter(line => /^\| `/.test(line) && /not yet proven/i.test(line)).flatMap(line => [...wordsIn(line.split(' | ')[0])])))
    const isUsed = (name: string) => tabs.has(name) || app.has(name) || USED_IN_A_PRIVATE_TAB.has(name)
    expect(values.filter(name => !older.includes(name) && !isUsed(name) && !marked.has(name))).toEqual([])
    // A mark that has outlived its reason sends people away from a piece that works.
    expect([...marked].filter(name => isUsed(name))).toEqual([])
    expect([...USED_IN_A_PRIVATE_TAB].filter(name => tabs.has(name) || app.has(name) || !values.includes(name))).toEqual([])
  })

  it.runIf(existsSync(PRIVATE))('has the pieces it says only a private tab uses, used there', () => {
    const taken = takenIn(['personal_extension/thinkingspace-personal'])
    expect([...USED_IN_A_PRIVATE_TAB].filter(name => !taken.has(name))).toEqual([])
  })
})
