import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { slashPathBlock } from './helpers/slashPathBlock'
// @ts-expect-error -- a plain script, with no types of its own
import { checkTabBlock } from '../scripts/personal-tabs-check.mjs'

interface Problem { file: string; line: number; what: string; instead: string }
const check = checkTabBlock as (folder: string, files: Record<string, string>) => { problems: Problem[]; notes: Array<{ kind: string; text: string }> }

const GOOD_TAB = `import { BookOpen } from 'lucide-react'
import { definePersonalTabBlock } from '@/kit/UIKit'
export default definePersonalTabBlock({ id: 'plants', label: 'Plants', icon: BookOpen, load: () => import('./PlantsTabOrch') })
`
const GOOD_PAGE = `import { TabPageBlock, TabWorkspaceBlock } from '@/kit/UIKit'
export default function PlantsTabOrch() {
  return <TabWorkspaceBlock tab="plants" title="Plants"><TabPageBlock title="Plants">hello</TabPageBlock></TabWorkspaceBlock>
}
`

function readFolder(dir: string): Record<string, string> {
  const out: Record<string, string> = {}
  const walk = (current: string) => {
    for (const name of readdirSync(current)) {
      const full = join(current, name)
      if (statSync(full).isDirectory()) walk(full)
      else if (/\.tsx?$/.test(name)) out[slashPathBlock(dir, full)] = readFileSync(full, 'utf-8')
    }
  }
  walk(dir)
  return out
}

describe('personal tab checker', () => {
  it.each(['@/kit', '@/components/kit', '@/components/kit/UIKit'])('lets a tab import from the older address %s, and says so once', (address) => {
    const old = (text: string) => text.replace('@/kit/UIKit', address)
    expect(check('plants', { 'tab.tsx': old(GOOD_TAB), 'PlantsTabOrch.tsx': old(GOOD_PAGE) })).toEqual({ problems: [], notes: [{ kind: 'address', file: '', line: 0, text: '2 files' }] })
    expect(check('plants', { 'tab.tsx': GOOD_TAB, 'PlantsTabOrch.tsx': GOOD_PAGE.replace('UIKit', 'NoSuchKit') }).problems).toHaveLength(1)
  })

  it('passes a minimal correct tab', () => {
    expect(check('plants', { 'tab.tsx': GOOD_TAB, 'PlantsTabOrch.tsx': GOOD_PAGE }).problems).toEqual([])
  })

  it.each(['example-tabs', 'reference-tabs'])('passes every tab in %s', (folder) => {
    const root = join(__dirname, '../src/personal_extension', folder)
    const starters = readdirSync(root).filter(name => statSync(join(root, name)).isDirectory())
    expect(starters.length).toBeGreaterThanOrEqual(3)
    for (const name of starters) expect(check(name, readFolder(join(root, name))).problems, name).toEqual([])
  })

  it('catches a rebuilt kit piece and names the piece to use', () => {
    const page = GOOD_PAGE.replace('hello', '<table><tbody /></table><button onClick={go}>Add</button><input value={x} />')
    const { problems } = check('plants', { 'tab.tsx': GOOD_TAB, 'PlantsTabOrch.tsx': page })
    expect(problems.map(problem => problem.what)).toEqual(['a hand-built <button>', 'a hand-built <table>', 'a hand-built <input>'])
    const boxed = GOOD_PAGE.replace('hello', '<div className="rounded-xl border border-border bg-card p-4">x</div>')
    expect(check('plants', { 'tab.tsx': GOOD_TAB, 'PlantsTabOrch.tsx': boxed }).problems.map(problem => problem.what)).toEqual(['a hand-built panel (its own background, border or shadow)'])
    expect(problems.find(problem => problem.what.includes('table'))?.instead).toContain('DataTableBlock')
  })

  it('catches reaching past the kit', () => {
    const page = `import { Button } from '@/components/lego_blocks/units/ui/button'
import { helper } from '../other-tab/helperBlock'
${GOOD_PAGE}
const saved = localStorage.getItem('plants')
const answer = await fetch('https://example.com')
setInterval(() => {}, 1000)
const tint = '#ff0000'
`
    const whats = check('plants', { 'tab.tsx': GOOD_TAB, 'PlantsTabOrch.tsx': page }).problems.map(problem => problem.what)
    expect(whats).toContain('an import from "@/components/lego_blocks/units/ui/button"')
    expect(whats).toContain('an import that leaves the tab\'s folder ("../other-tab/helperBlock")')
    expect(whats).toContain('browser storage')
    expect(whats).toContain('a direct fetch()')
    expect(whats).toContain('a repeating timer')
    expect(whats).toContain('a colour written by hand')
  })

  it('catches a key written into the code', () => {
    const page = `${GOOD_PAGE}\nconst apiKey = 'sk_live_abcdefghijklmnop1234'\n`
    expect(check('plants', { 'tab.tsx': GOOD_TAB, 'PlantsTabOrch.tsx': page }).problems.map(problem => problem.what)).toContain('what looks like a key written into the code')
  })

  it('catches a tab that is not wired correctly', () => {
    const whats = (files: Record<string, string>, folder = 'plants') => check(folder, files).problems.map(problem => problem.what)
    expect(whats({ 'PlantsTabOrch.tsx': GOOD_PAGE })).toContain('the folder has no tab.tsx')
    expect(whats({ 'tab.tsx': GOOD_TAB, 'PlantsTabOrch.tsx': GOOD_PAGE }, 'garden')).toContain('the id is "plants" but the folder is "garden"')
    expect(whats({ 'tab.tsx': GOOD_TAB })).toContain('load points at "./PlantsTabOrch", which does not exist')
    const bare = whats({ 'tab.tsx': GOOD_TAB, 'PlantsTabOrch.tsx': 'export default function PlantsTabOrch() { return null }' })
    expect(bare).toContain('the tab is not built in a TabWorkspaceBlock')
    expect(bare).toContain('no page is built in a TabPageBlock')
    expect(whats({ 'tab.tsx': GOOD_TAB.replace("import { BookOpen }", "import 'recharts'\nimport { BookOpen }"), 'PlantsTabOrch.tsx': GOOD_PAGE })).toContain('tab.tsx imports "recharts"')
    expect(whats({ 'tab.tsx': GOOD_TAB, 'PlantsTabOrch.tsx': GOOD_PAGE, 'helpers.ts': 'export const one = 1' })).toContain('"helpers.ts" does not follow the naming rule')
  })

  it('lets an engine use Node, and wants its reasons and the shared tools', () => {
    const tab = { 'tab.tsx': GOOD_TAB, 'PlantsTabOrch.tsx': GOOD_PAGE }
    const engine = "import { SerialPort } from 'node:fs'\nimport type { EngineToolsBlock } from '@/kit/engine'\nexport default {\n  label: 'Plants',\n  does: 'Reads the soil sensor on the desk.',\n  why: 'It is on a serial port, which a page cannot open.',\n  start: (tools: EngineToolsBlock) => ({}),\n}\n"
    const whats = (files: Record<string, string>) => check('plants', { ...tab, ...files }).problems.map(problem => problem.what)
    expect(whats({ 'engine.ts': engine })).toEqual([])
    expect(whats({ 'engine.ts': engine.replace(/ {2}why.*\n/, '') })).toEqual(['an engine that does not say why the kit could not do it'])
    expect(whats({ 'engine.ts': `${engine}safeStorage.encryptString('x')\nexecFile('ls')\nnew BrowserWindow()\nawait fetch('https://example.org')\n` })).toEqual(['its own encrypted storage', 'its own way of running a program', 'a window of its own', 'its own web request'])
    expect(whats({ 'engine/soilBlock.ts': 'export const one = 1' })).toEqual(['an engine/ folder without an engine.ts'])
    // The page may know the engine's types, never load its code; and a page still gets no Node
    expect(whats({ 'engine.ts': engine, 'soilBlock.ts': "import type { Soil } from './engine'" })).toEqual([])
    expect(whats({ 'engine.ts': engine, 'soilBlock.ts': "import { read } from './engine'" })).toHaveLength(1)
    expect(whats({ 'soilBlock.ts': "import { readFileSync } from 'node:fs'" })).toHaveLength(1)
  })

  it('does not fire on words inside comments', () => {
    const page = `// A <table> would be wrong here; fetch( is not used; localStorage neither.\n/* <button> */\n${GOOD_PAGE}`
    expect(check('plants', { 'tab.tsx': GOOD_TAB, 'PlantsTabOrch.tsx': page }).problems).toEqual([])
  })

  it('lets a line opt out with a reason, and lists it; a bare opt-out is a problem', () => {
    const excused = GOOD_PAGE.replace('hello', '{/* kit-exception: a drawing surface the kit has no piece for */}\n<canvas /><input type="range" /> {/* kit-exception: a slider */}')
    const result = check('plants', { 'tab.tsx': GOOD_TAB, 'PlantsTabOrch.tsx': excused })
    expect(result.problems).toEqual([])
    expect(result.notes.filter(note => note.kind === 'exception')).toHaveLength(2)
    const bare = GOOD_PAGE.replace('hello', '<input /> {/* kit-exception: */}')
    expect(check('plants', { 'tab.tsx': GOOD_TAB, 'PlantsTabOrch.tsx': bare }).problems.map(problem => problem.what)).toContain('a kit-exception with no reason')
  })

  it('reads a Windows checkout (CRLF) as it reads any other', () => {
    const crlf = (text: string) => text.replace(/\n/g, '\r\n')
    const excused = GOOD_PAGE.replace('hello', '{/* told */}\n// kit-exception: a slider\n<input type="range" />')
    const result = check('plants', { 'tab.tsx': crlf(GOOD_TAB), 'PlantsTabOrch.tsx': crlf(excused) })
    expect(result.problems).toEqual([])
    expect(result.notes).toEqual(check('plants', { 'tab.tsx': GOOD_TAB, 'PlantsTabOrch.tsx': excused }).notes)
    expect(result.notes).toMatchObject([{ kind: 'exception', text: 'a slider' }])
  })

  it('says that a piece has a newer name, and lets the old one pass', () => {
    const files = { 'tab.tsx': GOOD_TAB, 'PlantsTabOrch.tsx': GOOD_PAGE, 'readBlock.ts': "import { SyncAwayBlock } from '@/kit/UIKit'\n// DocumentProblemBlock in a comment is no use of it\nexport const away = () => new SyncAwayBlock('Not now')\n" }
    const result = checkTabBlock('plants', files)
    expect(result.problems).toEqual([])
    expect(result.notes).toEqual([{ kind: 'renamed', file: 'readBlock.ts', line: 1, text: 'SyncAwayBlock is now SyncAwayError' }])
  })

  it('names a label that is still coloured the older way, and leaves another piece\'s colour alone', () => {
    const page = (label: string) => ({ 'tab.tsx': GOOD_TAB, 'PlantsTabOrch.tsx': GOOD_PAGE, 'StateBlock.tsx': `import { ChipBadgeBlock } from '@/kit/UIKit'\nexport const State = () => ${label}\n` })
    for (const label of ['<ChipBadgeBlock color="amber">Late</ChipBadgeBlock>', '<ChipBadgeBlock\n  title="So"\n  color={isLate ? "amber" : "zinc"}\n>Late</ChipBadgeBlock>']) {
      const result = checkTabBlock('plants', page(label))
      expect(result.problems).toEqual([])
      expect(result.notes).toEqual([{ kind: 'renamed', file: 'StateBlock.tsx', line: 2, text: expect.stringContaining('`tone`') }])
    }
    expect(checkTabBlock('plants', page('<><ChipBadgeBlock tone="warn">Late</ChipBadgeBlock><TagLabelBlock color="teal">Fern</TagLabelBlock></>')).notes).toEqual([])
  })

  it('lists pieces marked as candidates for the kit', () => {
    const files = { 'tab.tsx': GOOD_TAB, 'PlantsTabOrch.tsx': GOOD_PAGE, 'RatingStarsBlock.tsx': "// kit-candidate: a five-star rating input\nexport function RatingStarsBlock() { return null }\n" }
    const result = check('plants', files)
    expect(result.problems).toEqual([])
    expect(result.notes).toEqual([{ kind: 'candidate', file: 'RatingStarsBlock.tsx', line: 1, text: 'a five-star rating input' }])
  })

  it('lets a tests/ file read local files with Node, and nothing else may', () => {
    const test = "import { readFileSync } from 'node:fs'\nimport { join } from 'node:path'\nimport { it } from 'vitest'\nimport { plants } from '../plantsBlock'\n"
    const files = { 'tab.tsx': GOOD_TAB, 'PlantsTabOrch.tsx': GOOD_PAGE, 'tests/plants.test.ts': test }
    expect(check('plants', files).problems).toEqual([])
    const sqlTest = "import { runTabSqlForTestBlock } from '@/kit/testing'\n"
    expect(check('plants', { ...files, 'tests/sql.test.ts': sqlTest }).problems).toEqual([])
    expect(check('plants', { ...files, 'plantsBlock.ts': sqlTest }).problems.map(problem => problem.file)).toEqual(['plantsBlock.ts'])
    const leaky = { ...files, 'plantsBlock.ts': "import { readFileSync } from 'node:fs'\n", 'tests/other.test.ts': "import { spawn } from 'node:child_process'\n" }
    expect(check('plants', leaky).problems.map(problem => problem.file).sort()).toEqual(['plantsBlock.ts', 'tests/other.test.ts'])
  })
})
