// Counts the lines of the app's source files and of their functions, so that large ones cannot grow.
//
// A file too long to read in one go is slow to change: whoever edits it, a person
// or an agent, works from a part of it. Files already over the limit may shrink,
// not grow; no other file may pass it. The same holds for functions, whose limit is lower:
// a file of 900 lines that is one function is no easier to change than a longer one.
//
// tests/fileSize.test.ts compares these counts with tests/fileSizeBaseline.json and
// tests/functionSizeBaseline.json.
// Contract: docs/contracts/CODE-ARCHITECTURE.md, "File Size".
//
//   node scripts/file-size.mjs           the files and functions over the limit, longest first
//   node scripts/file-size.mjs --check   fail when one grew, and save what got shorter (npm run check)
//   node scripts/file-size.mjs --write   save today's counts as the baseline
//                                        (npm run size:tighten)
//
// The private repository keeps its own baseline, as it does for style drift:
//   … --root <folder> --baseline <file> [--check | --write]
// Its functions are counted when a functionSizeBaseline.json lies beside that file.

import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { saveLowered } from './lower-baseline.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const FRONTEND = join(HERE, '..')
export const BASELINE = join(HERE, '../tests/fileSizeBaseline.json')
export const LIMIT = 1000
export const FUNCTION_BASELINE = join(HERE, '../tests/functionSizeBaseline.json')
export const FUNCTION_LIMIT = 150

const ROOTS = ['src', 'electron/src', 'scripts']
// Separate repositories most checkouts do not have (see privateFolderSeam.test.ts),
// and code copied in from elsewhere.
const SKIP = ['src/personal_extension/thinkingspace-personal', 'src/personal_extension/my-tabs', 'src/vendor']

/** Lines as `wc -l` counts them, plus a last line without a line break. */
export function countLines(text) {
  if (text === '') return 0
  return text.split('\n').length - (text.endsWith('\n') ? 1 : 0)
}

/** Every source file under `roots`: its path from `base` and its text. */
function* sourceFiles(base, roots) {
  const visit = function* (dir) {
    for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const full = join(dir, entry.name)
      const path = relative(base, full).split('\\').join('/')
      if (SKIP.includes(path) || entry.name === 'node_modules' || entry.name === '.git') continue
      if (entry.isDirectory()) yield* visit(full)
      else if (/\.(ts|tsx|css|mjs|cjs|js)$/.test(entry.name)) yield [path, readFileSync(full, 'utf-8')]
    }
  }
  for (const root of roots) if (existsSync(join(base, root))) yield* visit(join(base, root))
}

/** `{ 'src/App.tsx': 3474 }`: every source file over the limit, paths from `base` (frontend/ by default). */
export function countLongFiles(base = FRONTEND, limit = LIMIT, roots = ROOTS) {
  const counts = {}
  for (const [path, text] of sourceFiles(base, roots)) {
    const lines = countLines(text)
    if (lines > limit) counts[path] = lines
  }
  return counts
}

const NAME_MARK = ' › '

/** What a reader calls this function: its own name, else that of the variable, property or class it belongs to. */
function functionName(node) {
  const own = node.name?.getText() ?? (ts.isConstructorDeclaration(node) ? 'constructor' : null)
  if (own && ts.isClassLike(node.parent)) return `${node.parent.name?.getText() ?? 'class'}.${own}`
  if (own) return own
  for (let at = node.parent; at && !ts.isStatement(at); at = at.parent) {
    if ((ts.isVariableDeclaration(at) || ts.isPropertyAssignment(at) || ts.isPropertyDeclaration(at)) && at.name) return at.name.getText()
  }
  return 'unnamed'
}

/** The functions of one file over the limit. One inside another is part of the outer one, which is at least as long. */
export function longFunctionsIn(path, text, limit = FUNCTION_LIMIT) {
  const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true)
  const lineAt = (position) => source.getLineAndCharacterOfPosition(position).line
  const found = {}
  const visit = (node) => {
    if (!ts.isFunctionLike(node) || !node.body) return ts.forEachChild(node, visit)
    const lines = lineAt(node.end) - lineAt(node.getStart()) + 1
    if (lines <= limit) return
    const key = `${path}${NAME_MARK}${functionName(node)}`
    let unique = key
    for (let nth = 2; unique in found; nth += 1) unique = `${key} ${nth}`
    found[unique] = lines
  }
  visit(source)
  return found
}

/** `{ 'src/App.tsx › App': 812 }`. Only a file longer than the limit can hold such a function, so few are parsed. Tests are left out: a `describe` is not a function to read. */
export function countLongFunctions(base = FRONTEND, limit = FUNCTION_LIMIT, roots = ROOTS) {
  const counts = {}
  for (const [path, text] of sourceFiles(base, roots)) {
    if (/\.css$|\.test\.tsx?$/.test(path) || countLines(text) <= limit) continue
    Object.assign(counts, longFunctionsIn(path, text, limit))
  }
  return counts
}

/** The saved numbers, with a function that went to another file under its new address. */
export function followMoves(current, baseline) {
  const nameOf = (key) => key.slice(key.indexOf(NAME_MARK))
  const gone = Object.keys(baseline).filter((key) => !(key in current))
  const after = { ...baseline }
  for (const key of Object.keys(current).filter((k) => !(k in baseline))) {
    const from = gone.findIndex((old) => nameOf(old) === nameOf(key) && nameOf(key) !== `${NAME_MARK}unnamed`)
    if (from < 0) continue
    const [old] = gone.splice(from, 1)
    after[key] = baseline[old]
    delete after[old]
  }
  return after
}

/** Which functions grew or became long, one plain sentence each. */
export function compareFunctionSizes(current, baseline, limit = FUNCTION_LIMIT) {
  const allowed = followMoves(current, baseline)
  return Object.keys(current).sort().flatMap((key) => {
    const [now, before] = [current[key], allowed[key]]
    if (before === undefined) return [`${key} has ${now} lines; the limit for a function is ${limit}. Split it.`]
    return now > before ? [`${key} has ${now} lines and may have ${before}. Move ${now - before} or more out of it.`] : []
  })
}

/** Which files grew or became long, one plain sentence per file. */
export function compareFileSizes(current, baseline, limit = LIMIT) {
  const grew = []
  for (const path of Object.keys(current).sort()) {
    const now = current[path]
    const before = baseline[path]
    if (before === undefined) grew.push(`${path} has ${now} lines; the limit is ${limit}. Split it.`)
    else if (now > before) grew.push(`${path} has ${now} lines and may have ${before}. Move ${now - before} or more out of it.`)
  }
  return grew
}

const DO_FILE = 'Move a part with one job into its own file (docs/contracts/CODE-ARCHITECTURE.md, "File Size"). Do not raise the number.'
const DO_FUNCTION = 'Give a part with its own state or its own job its own hook, block or function (docs/contracts/CODE-ARCHITECTURE.md, "File Size"). Do not raise the number.'

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const option = (name) => { const at = process.argv.indexOf(name); return at < 0 ? null : process.argv[at + 1] }
  const root = option('--root')
  const where = root ? [resolve(root), ['.']] : [FRONTEND, ROOTS]
  const baseline = option('--baseline') ?? BASELINE
  const functionBaseline = join(dirname(baseline), 'functionSizeBaseline.json')
  const kinds = [
    { what: 'files', limit: LIMIT, baseline, counts: countLongFiles(where[0], LIMIT, where[1]), compare: compareFileSizes, todo: DO_FILE },
    ...(existsSync(functionBaseline) || process.argv.includes('--write')
      ? [{ what: 'functions', limit: FUNCTION_LIMIT, baseline: functionBaseline, counts: countLongFunctions(where[0], FUNCTION_LIMIT, where[1]), compare: compareFunctionSizes, todo: DO_FUNCTION, follow: followMoves }]
      : []),
  ]
  for (const { what, limit, baseline: list, counts, compare, todo, follow } of kinds) {
    if (process.argv.includes('--write')) {
      // Only ever tighter: what grew, or is new and long, has to be split.
      const before = existsSync(list) ? JSON.parse(readFileSync(list, 'utf-8')) : null
      const grew = before ? compare(counts, before) : []
      if (grew.length > 0) {
        console.error(`Not saved. These ${what} must get shorter first:\n  ${grew.join('\n  ')}`)
        process.exitCode = 1
        continue
      }
      writeFileSync(list, `${JSON.stringify(counts, null, 1)}\n`)
      console.log(`Saved ${Object.keys(counts).length} ${what} over ${limit} lines.`)
    } else if (process.argv.includes('--check')) {
      const grew = compare(counts, JSON.parse(readFileSync(list, 'utf-8')))
      saveLowered(list, counts, follow)
      if (grew.length > 0) {
        console.error(`Too long:\n  ${grew.join('\n  ')}\n${todo}`)
        process.exitCode = 1
      }
    } else {
      for (const [name, lines] of Object.entries(counts).sort((a, b) => b[1] - a[1])) console.log(`${String(lines).padStart(6)}  ${name}`)
      console.log(`${Object.keys(counts).length} ${what} over ${limit} lines`)
    }
  }
}
