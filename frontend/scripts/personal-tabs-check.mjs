#!/usr/bin/env node
// Checks every personal tab against the rules that keep tabs consistent and
// the app safe to update. Run from frontend/:
//
//   npm run tabs:check
//
// It reads source text only (no build), so it takes a moment and can be run
// after every edit. Each problem says what to do instead. A line can opt out
// with a comment on it or on the line above:
//
//   // kit-exception: <why the kit cannot do this>
//
// and a piece built inside a tab because the kit lacks it is marked
//
//   // kit-candidate: <what it is>
//
// Both are listed at the end of a run. That list is how the kit grows: when
// two tabs carry the same candidate, it moves into the kit
// (docs/personal-tabs/README.md, "When the kit is missing something").

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readEngineMeta } from './engines.mjs'
import { findHeavyCode } from './heavy-code.mjs'
import { FIRST_KIT_IMPORT, KIT_IMPORT, KITS } from './kit-names.mjs'

const FRONTEND = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const TAB_ROOTS = ['src/personal_extension/my-tabs', 'src/personal_extension/thinkingspace-personal/tabs', 'src/personal_extension/example-tabs', 'src/personal_extension/reference-tabs']
// The five kits, and all of them at once. The kit's first address keeps working for good: it is read as the
// one of today, and a run names the tabs that still use it.
const KIT_ADDRESSES = new Set([KIT_IMPORT, ...KITS.map(kit => `${KIT_IMPORT}/${kit}`)])
const isFirstAddress = source => source === FIRST_KIT_IMPORT || source.startsWith(`${FIRST_KIT_IMPORT}/`)
const todaysAddress = source => (isFirstAddress(source) ? KIT_IMPORT + source.slice(FIRST_KIT_IMPORT.length) : source)
const ALLOWED_PACKAGES = new Set(['react', 'lucide-react', ...KIT_ADDRESSES])
// A tab's tests/ folder runs in Node under vitest, never in the app, and must
// read local documents that cannot be in any repository (TAB_FIXTURES_DIR,
// docs/personal-tabs/TESTS.md). Its files may also import these, and the kit's
// Node-only test pieces, which must never reach the app's bundle.
const TEST_PACKAGES = new Set(['vitest', `${KIT_IMPORT}/testing`, 'node:fs', 'node:path', 'fs', 'path'])
const isTestFile = file => file.startsWith('tests/')
const TAB_ID = /^[a-z0-9][a-z0-9-]{0,39}$/

// A hand-built element, and the kit piece that already does its job.
const HAND_BUILT = [
  [/<button[\s>]/, 'a hand-built <button>', 'Button, IconButtonBlock, or an `actions` list (ActionBarBlock)'],
  [/<table[\s>]/, 'a hand-built <table>', 'DataTableBlock'],
  [/<input[\s/>]/, 'a hand-built <input>', 'TextFieldBlock, NumberFieldBlock, DateFieldBlock, CheckboxBlock or SearchFieldBlock'],
  [/<select[\s>]/, 'a hand-built <select>', 'SelectFieldBlock (or WorkspaceSegmentedBlock for two to four choices)'],
  [/<textarea[\s>]/, 'a hand-built <textarea>', 'TextAreaFieldBlock'],
  [/<form[\s>]/, 'a hand-built <form>', 'FormBlock, or `onSubmit` on SidePanelBlock'],
  [/<dialog[\s>]/, 'a hand-built <dialog>', 'DialogBlock, ConfirmDialogBlock or SidePanelBlock'],
  [/<h1[\s>]/, 'a hand-built page title', "TabPageBlock's `title`"],
  [/\bbg-card\b|\bbg-white\b|shadow-\[|\bborder-border\b/, 'a hand-built panel (its own background, border or shadow)', 'WorkspacePanelBlock, or the piece that already comes as a panel (SummaryPanelBlock, DataTableBlock, ListGroupBlock, ChartBlock)'],
]

// A piece's older name, and the one to write now. The old one keeps working for good: this only
// says so, it never fails.
export const RENAMED = {
  DocumentProblemBlock: 'DocumentError',
  SyncNotCoveredBlock: 'SyncNotCoveredError',
  SyncNeedsYouBlock: 'SyncNeedsYouError',
  SyncAwayBlock: 'SyncAwayError',
  TAB_WORKBOOK_INDIAN_NUMBER_FORMAT_BLOCK: "grouping: 'indian' on the column",
  WorkspaceWidePanelBlock: 'SidePanelBlock with `wide`',
  WorkspaceSectionLabelBlock: 'HeadingBlock',
  StatBlock: 'StatCellBlock in a StatStripBlock',
  StatRowBlock: 'StatStripBlock',
  TableTreeCellBlock: 'TableNameCellBlock',
}
const OLD_CHIP_COLOR = 'ChipBadgeBlock with `color` is now `tone`, by what it means (`color` also puts a capital on every word)'
const OLD_NAME = new RegExp(`\\b(?:${Object.keys(RENAMED).join('|')})\\b`, 'g')

// Things a tab must reach through the kit, and why.
const OFF_LIMITS = [
  [/\blocalStorage\b|\bsessionStorage\b|\bindexedDB\b/, 'browser storage', 'useTabRecordsBlock / useTabLogBlock / useTabSettingsBlock (the vault; they already open from a device cache), useTabCachedBlock to keep something slow to work out, useTabChoiceBlock for how the person likes to look at something, or useSessionStateBlock for what only this visit needs'],
  [/(?<![\w.])fetch\s*\(/, 'a direct fetch()', 'fetchTabWebTextOrch / fetchTabWebJsonOrch, or requestWithTabSecretOrch when a key is needed'],
  [/window\.electronAPI/, 'the desktop bridge used directly', 'the kit function for that job; if there is none, mark a kit-candidate'],
  [/\bsetInterval\s*\(/, 'a repeating timer', 'nothing: tabs reload when their data changes and when the window returns (docs/contracts/ENERGY.md)'],
  [/\bgetVaultFS\b/, 'the vault file layer used directly', 'the data hooks, or for any other file readTabVaultTextOrch / listTabVaultFilesOrch / writeTabVaultTextOrch: none overwrites a file it could not read'],
  [/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b(?![0-9a-zA-Z-])|\brgba?\(/, 'a colour written by hand', "the theme's classes (text-foreground, bg-card, border-border…) or a ChipBadgeBlock colour"],
  [/(api[_-]?key|secret|token|password)\s*[:=]\s*['"`][A-Za-z0-9_\-]{16,}['"`]/i, 'what looks like a key written into the code', 'useTabSecretBlock + SecretFieldBlock: a key is typed by the person and kept encrypted, never committed'],
]

// A tab's engine (engine.ts and the engine/ folder) runs in the app's main process, not in the
// page: docs/personal-tabs/ENGINES.md. It may use Node, and these; the kit gives it types only.
const isEngineFile = file => file === 'engine.ts' || file.startsWith('engine/')
// What a tab brings to `thinkspc` (command.ts and the command/ folder) runs in the person's terminal:
// docs/personal-tabs/COMMANDS.md. It may use Node, and the kit's pieces that need no page.
const isCommandFile = file => file === 'command.ts' || file.startsWith('command/')
const COMMAND_KIT = `${KIT_IMPORT}/command`
const ENGINE_PACKAGES = new Set(['electron', `${KIT_IMPORT}/engine`])
// What an engine would otherwise build a second time. The general form is the kit's or the app's.
const ENGINE_REBUILDS = [
  [/\bsafeStorage\b/, 'its own encrypted storage', "useTabSecretBlock when one site's key is all you need, else the engine's tools.secureStore"],
  [/\b(?:exec|execFile|execSync|execFileSync|spawn|spawnSync|fork)\s*\(/, 'its own way of running a program', 'tools.run: no shell, and from a folder that raises no macOS prompt'],
  [/\bnew\s+BrowserWindow\b/, 'a window of its own', 'printTabWebPageOrch to keep a page as a PDF'],
  [/(?<![\w.])fetch\s*\(|\bnet\.(?:fetch|request)\s*\(|\bhttps?\.(?:get|request)\s*\(/, 'its own web request', 'fetchTabWebTextOrch, fetchTabWebBytesOrch or requestWithTabSecretOrch in the page. When the site needs what they cannot send, say what in the exception'],
  [/['"](?:imapflow|mailparser|nodemailer|node:tls|tls|node:net)['"]/, 'its own mail or socket connection', "the kit's mail: fetchTabMailOrch, markTabMailOrch"],
  [/\bipcMain\b/, 'a door of its own into the app', 'a call returned from start(): pages reach it through useTabEngineBlock'],
  [/\bsetInterval\s*\(/, 'a repeating timer', 'defineTabSyncOrch in the tab (docs/contracts/ENERGY.md)'],
]

function listFiles(dir) {
  const out = []
  for (const name of readdirSync(dir)) {
    if (name.startsWith('.') || name === 'node_modules') continue
    const full = join(dir, name)
    if (statSync(full).isDirectory()) out.push(...listFiles(full))
    else if (/\.(ts|tsx)$/.test(name)) out.push(full)
  }
  return out
}

/** Blank out comments and strings' contents so a rule never fires on prose; line numbers are kept. */
function codeOnly(text) {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, match => match.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:'"`\\])\/\/.*$/gm, (match, lead) => lead + ' '.repeat(match.length - lead.length))
}

/**
 * Check one tab. `written` maps each path relative to the tab's folder to its
 * text. Returns problems (must be fixed) and notes (exceptions, candidates, older names).
 */
export function checkTabBlock(folderName, written, { starter = false } = {}) {
  // Git for Windows checks files out with CRLF, and a pattern's `$` does not match before a "\r".
  const files = Object.fromEntries(Object.entries(written).map(([file, text]) => [file, text.replace(/\r\n/g, '\n')]))
  const problems = []
  const notes = []
  const fromFirstAddress = new Set()
  const add = (file, line, what, instead) => problems.push({ file, line, what, instead })

  if (!TAB_ID.test(folderName)) add('', 0, `the folder name "${folderName}" is not a valid tab id`, 'lowercase letters, digits and dashes, such as "reading-list"')

  const manifestPath = files['tab.tsx'] !== undefined ? 'tab.tsx' : files['tab.ts'] !== undefined ? 'tab.ts' : null
  let pageFile = null
  if (!manifestPath) {
    add('', 0, 'the folder has no tab.tsx', "a tab.tsx that default-exports definePersonalTabBlock({ id, label, icon, load })")
  } else {
    const text = files[manifestPath]
    if (!/export default definePersonalTabBlock\(/.test(text)) add(manifestPath, 1, 'tab.tsx does not default-export definePersonalTabBlock({ … })', 'copy tab.tsx from a starter tab')
    const id = /\bid:\s*['"]([^'"]+)['"]/.exec(text)?.[1]
    if (id !== folderName) add(manifestPath, 1, `the id is "${id ?? '(missing)'}" but the folder is "${folderName}"`, 'make them the same: the id is also the address and the data folder')
    const load = /load:\s*\(\)\s*=>\s*import\(\s*['"]\.\/([^'"]+)['"]\s*\)/.exec(text)?.[1]
    if (!load) {
      add(manifestPath, 1, "there is no load: () => import('./…TabOrch')", 'the page must be imported lazily, so it is fetched only when the tab is opened')
    } else {
      pageFile = [`${load}.tsx`, `${load}.ts`, load].find(candidate => files[candidate] !== undefined) ?? null
      if (!pageFile) add(manifestPath, 1, `load points at "./${load}", which does not exist`, 'point it at the tab\'s page file')
      else if (!/TabOrch\.tsx$/.test(pageFile)) add(pageFile, 1, 'the page file is not named …TabOrch.tsx', 'rename it (for example ReadingListTabOrch.tsx); orchestrators end in Orch')
    }
    for (const match of text.matchAll(/^import\s[^'"]*['"]([^'"]+)['"]/gm)) {
      if (!KIT_ADDRESSES.has(todaysAddress(match[1])) && match[1] !== 'lucide-react') add(manifestPath, 1, `tab.tsx imports "${match[1]}"`, 'tab.tsx is loaded at app start: it may import only the kit and an icon. Everything else belongs in the page file')
    }
  }

  if (pageFile && !/<TabWorkspaceBlock[\s>]/.test(files[pageFile])) add(pageFile, 1, 'the tab is not built in a TabWorkspaceBlock', 'wrap the whole tab in <TabWorkspaceBlock tab=… title=… sections=…>: it is the frame (sidebar, ground, notices) every tab shares with F9')
  if (!Object.values(files).some(text => /<TabPageBlock[\s>]/.test(text))) add(pageFile ?? '', 1, 'no page is built in a TabPageBlock', 'each view and each thing gets a <TabPageBlock title=…>: it owns the title, the actions and the summary column')

  const engineText = files['engine.ts']
  if (engineText !== undefined) {
    if (starter) add('engine.ts', 1, 'an example or reference tab with an engine', 'nothing: these show what the kit does, and never ask for more')
    const meta = readEngineMeta(engineText)
    if (!meta.label) add('engine.ts', 1, 'an engine with no label', "label: '…', the tab's name, as one plain string on its own line")
    if (!meta.does || meta.does.length < 20) add('engine.ts', 1, 'an engine that does not say what it does', "does: '…', a sentence the person reads before saying yes, as one plain string on its own line")
    if (!meta.why || meta.why.length < 20) add('engine.ts', 1, 'an engine that does not say why the kit could not do it', "why: '…', as one plain string on its own line. If the kit can do it, there is no engine; if any tab could use the piece, ask for it (docs/workflows/request-a-kit-piece.md)")
  } else if (Object.keys(files).some(isEngineFile)) add('', 0, 'an engine/ folder without an engine.ts', 'engine.ts is the way in (docs/personal-tabs/ENGINES.md)')

  for (const [file, text] of Object.entries(files)) {
    const engine = isEngineFile(file)
    const command = isCommandFile(file)
    const base = file.split('/').pop()
    if (file !== manifestPath && file !== 'engine.ts' && file !== 'command.ts' && !isTestFile(file) && !/^(use[A-Z]\w*|\w+Block|\w+Orch)\.tsx?$/.test(base)) {
      add(file, 1, `"${base}" does not follow the naming rule`, 'name files …Block.ts(x), use….ts or …Orch.tsx (docs/contracts/CODE-ARCHITECTURE.md)')
    }
    const rawLines = text.split('\n')
    const lines = codeOnly(text).split('\n')
    // The words after a marker, without a comment's closing `*/}`. Null when the line has no such marker.
    const markerText = (raw, marker) => {
      const found = new RegExp(`${marker}:(.*)$`).exec(raw ?? '')
      return found ? found[1].split('*/')[0].trim() : null
    }
    // Only an exception that gives its reason switches a rule off.
    const excused = index => Boolean(markerText(rawLines[index], 'kit-exception') || markerText(rawLines[index - 1], 'kit-exception'))
    rawLines.forEach((raw, index) => {
      const exception = markerText(raw, 'kit-exception')
      if (exception) notes.push({ kind: 'exception', file, line: index + 1, text: exception })
      if (exception === '') add(file, index + 1, 'a kit-exception with no reason', 'say why the kit cannot do this, after the colon')
      const candidate = markerText(raw, 'kit-candidate')
      if (candidate) notes.push({ kind: 'candidate', file, line: index + 1, text: candidate })
    })
    // Each older name once a file, where it first stands.
    for (const old of new Set(lines.join('\n').match(OLD_NAME) ?? [])) {
      notes.push({ kind: 'renamed', file, line: lines.findIndex(line => new RegExp(`\\b${old}\\b`).test(line)) + 1, text: `${old} is now ${RENAMED[old]}` })
    }
    // Not a name but a prop: the older way to colour a label.
    const coloured = /<ChipBadgeBlock\b(?:(?!\/?>\s*[^=\s])[\s\S]){0,400}?\scolor=/.exec(lines.join('\n'))
    if (coloured) notes.push({ kind: 'renamed', file, line: lines.join('\n').slice(0, coloured.index).split('\n').length, text: OLD_CHIP_COLOR })
    // What holds memory after nobody needs it. An engine has no page, so only its caches count.
    for (const { line, what, instead } of isTestFile(file) || command ? [] : findHeavyCode(text)) {
      if (!excused(line - 1) && (!engine || what === 'a cache without an end')) add(file, line, what, `use ${instead}`)
    }
    lines.forEach((line, index) => {
      if (excused(index)) return
      const from = /(?:^|\s)from\s+['"]([^'"]+)['"]|^\s*import\s+['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/.exec(rawLines[index])
      const written = line.trim() && from ? (from[1] ?? from[2] ?? from[3]) : null
      const source = written && todaysAddress(written)
      if (source) {
        if (written === KIT_IMPORT || isFirstAddress(written)) fromFirstAddress.add(file)
        if (source.startsWith('.')) {
          const target = relative('.', join(dirname(file), source)).split('\\').join('/')
          if (target.startsWith('..')) add(file, index + 1, `an import that leaves the tab's folder ("${source}")`, 'a tab uses only its own files and the kit, so the app can change without breaking it')
          else if (!engine && !isTestFile(file) && /^engine(?:\/|$)/.test(target) && !/^\s*(?:import|export)\s+type\b/.test(rawLines[index])) add(file, index + 1, `the engine's code imported into the page ("${source}")`, 'import type { … }: the page calls the engine through useTabEngineBlock and never loads it')
          else if (!command && !isTestFile(file) && /^command(?:\/|$)/.test(target)) add(file, index + 1, `the command line's code imported into the app ("${source}")`, 'nothing from command.ts or command/: what both need goes in a file beside them that imports nothing')
        } else if (command && (source.startsWith('node:') || source === COMMAND_KIT)) {
          // Node, and what the kit has for a command
        } else if (command && KIT_ADDRESSES.has(source)) {
          add(file, index + 1, `the kit's page pieces in a command ("${source}")`, `import from '${COMMAND_KIT}': the rest would put the app's pages into the command line`)
        } else if (engine && (source.startsWith('node:') || ENGINE_PACKAGES.has(source))) {
          // Node and Electron are what an engine is for
        } else if (!ALLOWED_PACKAGES.has(source) && !(isTestFile(file) && TEST_PACKAGES.has(source))) {
          add(file, index + 1, `an import from "${source}"`, `import from the kit that has it ('${KIT_IMPORT}/UIKit', … : docs/personal-tabs/KIT.md). If the kit has no such piece, build it in this folder and mark it "// kit-candidate: …"`)
        }
      }
      if (engine) {
        for (const [pattern, what, instead] of ENGINE_REBUILDS) if (line.trim() && pattern.test(rawLines[index].replace(/\/\/.*$/, ''))) add(file, index + 1, what, `use ${instead}`)
        return
      }
      // A script of the person's own in their terminal: what follows is about pages.
      if (command) return
      for (const [pattern, what, instead] of HAND_BUILT) if (pattern.test(line)) add(file, index + 1, what, `use ${instead} from the kit`)
      // Rules about values look at the raw line: the stripped one has no string contents left... except
      // that comments are gone from `line`, so test raw only where the line still has code.
      if (!line.trim()) return
      for (const [pattern, what, instead] of OFF_LIMITS) if (pattern.test(rawLines[index].replace(/\/\/.*$/, ''))) add(file, index + 1, what, `use ${instead}`)
    })
  }
  if (fromFirstAddress.size > 0) notes.push({ kind: 'address', file: '', line: 0, text: `${fromFirstAddress.size} file${fromFirstAddress.size === 1 ? '' : 's'}` })
  return { problems, notes }
}

function run() {
  let tabCount = 0
  let problemCount = 0
  const allNotes = []
  for (const root of TAB_ROOTS) {
    const rootDir = join(FRONTEND, root)
    if (!existsSync(rootDir)) continue
    for (const name of readdirSync(rootDir).sort()) {
      const tabDir = join(rootDir, name)
      if (name.startsWith('.') || !statSync(tabDir).isDirectory()) continue
      // A repository's own folders (docs, scripts) are not tabs unless they hold a tab.tsx or look like one.
      const files = Object.fromEntries(listFiles(tabDir).map(full => [relative(tabDir, full).split('\\').join('/'), readFileSync(full, 'utf-8')]))
      if (Object.keys(files).length === 0) continue
      tabCount += 1
      const { problems, notes } = checkTabBlock(name, files, { starter: /(example|reference)-tabs$/.test(root) })
      for (const note of notes) allNotes.push({ ...note, tab: `${root}/${name}` })
      if (problems.length === 0) {
        console.log(`ok    ${root}/${name}`)
        continue
      }
      problemCount += problems.length
      console.log(`FAIL  ${root}/${name}`)
      for (const problem of problems) {
        const where = problem.file ? `${root}/${name}/${problem.file}${problem.line ? `:${problem.line}` : ''}` : `${root}/${name}`
        console.log(`  ${where}\n      found: ${problem.what}\n      do:    ${problem.instead}`)
      }
    }
  }
  const candidates = allNotes.filter(note => note.kind === 'candidate')
  const exceptions = allNotes.filter(note => note.kind === 'exception')
  if (candidates.length > 0) {
    console.log('\nKit candidates (built inside a tab because the kit lacks them; when two tabs need one, move it into the kit):')
    for (const note of candidates) console.log(`  ${note.tab}/${note.file}:${note.line}  ${note.text}`)
  }
  if (exceptions.length > 0) {
    console.log('\nKit exceptions (rules switched off on purpose):')
    for (const note of exceptions) console.log(`  ${note.tab}/${note.file}:${note.line}  ${note.text}`)
  }
  const renamed = allNotes.filter(note => note.kind === 'renamed')
  if (renamed.length > 0) {
    console.log('\nOlder names (they keep working; write the new one when you are there anyway):')
    for (const note of renamed) console.log(`  ${note.tab}/${note.file}:${note.line}  ${note.text}`)
  }
  const addresses = allNotes.filter(note => note.kind === 'address')
  if (addresses.length > 0) {
    console.log(`\nTabs that import from the kit's older addresses, '${FIRST_KIT_IMPORT}' or '${KIT_IMPORT}' without a kit's name (both keep working; \`npm run kit:imports -- <folder>\` writes the ones of today):`)
    for (const note of addresses) console.log(`  ${note.tab}  ${note.text}`)
  }
  console.log(`\n${tabCount} tab${tabCount === 1 ? '' : 's'} checked, ${problemCount} problem${problemCount === 1 ? '' : 's'}.`)
  if (problemCount > 0) {
    console.log('Fix each "found" by doing its "do". What each kit piece is for: docs/personal-tabs/KIT.md')
    process.exit(1)
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run()
