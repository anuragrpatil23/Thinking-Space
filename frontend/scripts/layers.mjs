// Holds the layer names true: who may import whom, no circles, and no file that only hands on another.
//
// `units/`, `integrations/` and `orchestrators/` tell a reader what a file rests on. That is only
// worth something while it is so everywhere. What is not true today is listed in
// tests/layersBaseline.json, one line each; the list may get shorter, never longer.
// Contract: docs/contracts/CODE-ARCHITECTURE.md, "Layers".
//
//   node scripts/layers.mjs           everything that is not true, and what to do
//   node scripts/layers.mjs --check   fail on what is new, and take off the list what was mended (npm run check)
//   node scripts/layers.mjs --write   save today's list, which only ever gets shorter
//
// The private repository has the same folders and keeps its own list, as it does for file sizes:
//   … --root <folder> --baseline <file> [--check | --write]
// There a file of the app stands as `@/…`, and its folder says its layer too.

import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { saveLowered } from './lower-baseline.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const SRC = join(HERE, '../src')
export const LAYERS_BASELINE = join(HERE, '../tests/layersBaseline.json')

// Lowest first. A file imports from its own row and the rows above it here, never from one below.
// A hook and a unit may use each other, so they share a row.
const LAYERS = [
  ['services/lego_blocks/units'],
  ['services/lego_blocks/integrations'],
  ['services/orchestrators'],
  ['components/lego_blocks/units', 'components/lego_blocks/hooks'],
  ['components/lego_blocks/integrations'],
  ['components/orchestrators'],
  ['pages'],
]
// Other repositories, the kit (handing on is what it is for), and what a repository has beside its code.
const SKIP = ['personal_extension', 'vendor', 'kit', 'components/kit', 'tests', 'node_modules', '.git']

/** A file of the app, seen from another repository. */
const APP = '@/'
const layerOf = (path) => LAYERS.findIndex((folders) => folders.some((folder) => path.replace(APP, '').startsWith(`${folder}/`)))

function sourceFiles(dir, base) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name)
    const path = relative(base, full).split('\\').join('/')
    if (entry.isDirectory()) return SKIP.includes(path) ? [] : sourceFiles(full, base)
    return /\.tsx?$/.test(entry.name) && !entry.name.endsWith('.d.ts') ? [path] : []
  })
}

/** The file an import names, as a path from `root`, or `@/…` for one of the app's; null for a package or a file outside both. */
function resolveImport(root, app, importer, name) {
  const full = name.startsWith(APP) ? join(app, name.slice(APP.length)) : name.startsWith('.') ? join(root, dirname(importer), name) : null
  if (!full) return null
  const found = [full, `${full}.ts`, `${full}.tsx`, join(full, 'index.ts')].find((one) => existsSync(one) && statSync(one).isFile())
  if (!found) return null
  const from = (folder) => relative(folder, found).split('\\').join('/')
  if (!from(root).startsWith('..')) return from(root)
  return from(app).startsWith('..') ? null : `${APP}${from(app)}`
}

const isTypeOnly = (statement) => {
  const clause = ts.isImportDeclaration(statement) ? statement.importClause : statement
  const names = (ts.isImportDeclaration(statement) ? clause?.namedBindings : statement.exportClause)?.elements
  return Boolean(clause?.isTypeOnly) || Boolean(!clause?.name && names?.length && names.every((one) => one.isTypeOnly))
}

/** What one file takes when it loads, what it takes later (`import()`), and whether it does nothing but hand on. */
export function readFile(text, path = 'file.tsx') {
  const { statements } = ts.createSourceFile(path, text, ts.ScriptTarget.Latest)
  const isFrom = (one) => (ts.isImportDeclaration(one) || ts.isExportDeclaration(one)) && one.moduleSpecifier
  const lines = text.split('\n').filter((line) => !/^\s*(\/\/|\*|\/\*)/.test(line)).join('\n')
  return {
    now: statements.filter((one) => isFrom(one) && !isTypeOnly(one)).map((one) => one.moduleSpecifier.text),
    later: [...lines.matchAll(/(?<!typeof )\bimport\(\s*(?:\/\*.*?\*\/\s*)?['"]([^'"]+)['"]/g)].map((match) => match[1]),
    onlyHandsOn: statements.some(ts.isExportDeclaration) && statements.every((one) => ts.isImportDeclaration(one) || ts.isExportDeclaration(one)),
  }
}

/** Groups of files that need each other to load (Tarjan's strongly connected components of more than one file). */
export function findCircles(edges) {
  const [index, low, stack, circles] = [new Map(), new Map(), [], []]
  const visit = (at) => {
    index.set(at, index.size)
    low.set(at, index.get(at))
    stack.push(at)
    for (const to of edges.get(at) ?? []) {
      if (!index.has(to)) visit(to)
      if (stack.includes(to)) low.set(at, Math.min(low.get(at), low.get(to)))
    }
    if (low.get(at) !== index.get(at)) return
    const circle = stack.splice(stack.indexOf(at))
    if (circle.length > 1) circles.push(circle.sort())
  }
  for (const at of edges.keys()) if (!index.has(at)) visit(at)
  return circles
}

/** `{ 'a.ts imports b.ts': 1 }`: every place under `root` where the layer names are not true. */
export function findLayerFaults(root = SRC, app = root) {
  const faults = {}
  const edges = new Map()
  for (const path of sourceFiles(root, root).sort()) {
    const { now, later, onlyHandsOn } = readFile(readFileSync(join(root, path), 'utf-8'), path)
    const targets = (names) => [...new Set(names.map((name) => resolveImport(root, app, path, name)).filter(Boolean))]
    const loads = targets(now)
    edges.set(path, loads)
    const own = layerOf(path)
    if (own >= 0) for (const to of targets([...now, ...later])) if (layerOf(to) > own) faults[`${path} imports ${to}`] = 1
    // A file that hands on one beside the main process is how the screens reach it, so that is not one.
    // Nor is one at the top of another repository: the app looks those up by name (privateFolderBlock.ts).
    const isWayIn = root !== app && !path.includes('/')
    if (onlyHandsOn && loads.length > 0 && !isWayIn) faults[`${path} only hands on`] = 1
  }
  for (const circle of findCircles(edges)) faults[`circle: ${circle.join(', ')}`] = 1
  return faults
}

/** One plain sentence for a fault: what it is and what to do. */
export function explainFault(fault) {
  if (fault.startsWith('circle: ')) return `These files need each other to load: ${fault.slice(8)}. Move what they share into a file of its own that imports none of them.`
  if (fault.endsWith(' only hands on')) return `${fault} other files. Let its importers take the block itself, and delete it.`
  const [from, to] = fault.split(' imports ')
  return `${from} imports ${to}, which is a higher layer. Move the part it needs down to its own layer, or move ${from.split('/').pop()} up to where it belongs.`
}

/** The faults that are not on the list. */
export const newFaults = (now, listed) => Object.keys(now).filter((fault) => !listed[fault]).sort()

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const option = (name) => { const at = process.argv.indexOf(name); return at < 0 ? null : process.argv[at + 1] }
  const root = option('--root')
  const baseline = option('--baseline') ?? LAYERS_BASELINE
  const faults = root ? findLayerFaults(resolve(root), SRC) : findLayerFaults()
  const listed = existsSync(baseline) ? JSON.parse(readFileSync(baseline, 'utf-8')) : null
  if (process.argv.includes('--check') || process.argv.includes('--write')) {
    const fresh = listed ? newFaults(faults, listed) : []
    if (fresh.length > 0) {
      console.error(`The layers (docs/contracts/CODE-ARCHITECTURE.md, "Layers"):\n  ${fresh.map(explainFault).join('\n  ')}`)
      process.exitCode = 1
    }
    if (listed) saveLowered(baseline, faults)
    else if (process.argv.includes('--write')) writeFileSync(baseline, `${JSON.stringify(faults, null, 1)}\n`)
    else { console.error(`There is no list at ${baseline}.`); process.exitCode = 1 }
  } else {
    for (const fault of Object.keys(faults)) console.log(explainFault(fault))
    console.log(`${Object.keys(faults).length} places`)
  }
}
