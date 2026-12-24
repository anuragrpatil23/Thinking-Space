// Counts what a private workspace takes from the app past the kit, so that the number can only go down.
//
// A personal tab may import only the kit, and `npm run tabs:check` holds it to that. A larger workspace
// that is older than the kit cannot do that in one go. So it is counted: a change leaves the count the
// same or lowers it. That way the kit is proven by the large workspaces too, not only by small tabs.
//
// One is one file taking from one of the app's modules by its own path, not from one of the kits.
// `tabs/` (tabs:check has it) and tests are left out.
// Contract: docs/contracts/CODE-ARCHITECTURE.md, "Past the Kit".
//
//   node scripts/kit-past.mjs --root <folder>                      the pieces the kit already has, file by file
//   … --baseline <file> --check | --write                          fail when it rose and save a lower one, or save the first

import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { kitOfNames } from './kit-names.mjs'

const SRC = join(dirname(fileURLToPath(import.meta.url)), '../src')
const KIT = 'kit'
const FIRST_KIT = 'components/kit'

/** `[{ from, names }]`: each thing a file imports, re-exports or loads later, with the names it takes. */
export function importsOf(text, name = 'file.tsx') {
  const found = []
  const visit = (node) => {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier) {
      const list = ts.isImportDeclaration(node) ? node.importClause?.namedBindings : node.exportClause
      const names = (list?.elements ?? []).map((one) => (one.propertyName ?? one.name).text)
      found.push({ from: node.moduleSpecifier.text, names })
    } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword && node.arguments[0] && ts.isStringLiteralLike(node.arguments[0])) {
      found.push({ from: node.arguments[0].text, names: [] })
    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument) && ts.isStringLiteral(node.argument.literal)) {
      found.push({ from: node.argument.literal.text, names: [] })
    }
    ts.forEachChild(node, visit)
  }
  visit(ts.createSourceFile(name, text, ts.ScriptTarget.Latest, true))
  return found
}

function sourceFiles(dir, base = dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) {
      const skipped = ['tests', 'node_modules', '.git'].includes(entry.name) || relative(base, full) === 'tabs'
      return skipped ? [] : sourceFiles(full, base)
    }
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [full] : []
  })
}

/** `[{ file, module, inKit }]`, one for each file and app module; `inKit` are the names the kit has. */
export function takenPastKit(root, src = SRC) {
  const kitNames = kitOfNames(join(src, KIT))
  const within = (folder, path) => { const way = relative(folder, path); return way !== '' && !way.startsWith('..') }
  return sourceFiles(root).sort().flatMap((full) => {
    const modules = new Map()
    for (const { from, names } of importsOf(readFileSync(full, 'utf-8'), full)) {
      const target = from.startsWith('@/') ? join(src, from.slice(2)) : from.startsWith('.') ? resolve(dirname(full), from) : null
      if (!target || !within(src, target) || within(root, target) || target === root) continue
      const module = relative(src, target).split('\\').join('/').replace(/\.tsx?$/, '').replace(/\/index$/, '')
      if ([KIT, FIRST_KIT].some((kit) => module === kit || module.startsWith(`${kit}/`))) continue // the kit, and its entries for engines and tests
      modules.set(module, [...(modules.get(module) ?? []), ...names.filter((name) => kitNames.has(name))])
    }
    return [...modules].map(([module, inKit]) => ({ file: relative(root, full).split('\\').join('/'), module, inKit }))
  })
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const option = (name) => { const at = process.argv.indexOf(name); return at < 0 ? null : process.argv[at + 1] }
  if (!option('--root')) { console.error('Say which folder: --root <folder>'); process.exit(2) }
  const baseline = option('--baseline')
  const taken = takenPastKit(resolve(option('--root')))
  const known = taken.filter((one) => one.inKit.length > 0)
  const before = baseline && existsSync(baseline) ? JSON.parse(readFileSync(baseline, 'utf-8')).pastTheKit : null
  const more = `${taken.length} imports go past the kit, and ${before} may.`
  if (process.argv.includes('--write')) {
    // Only ever tighter, as with the file sizes.
    if (before !== null && taken.length > before) { console.error(`Not saved. ${more}`); process.exit(1) }
    writeFileSync(baseline, `${JSON.stringify({ pastTheKit: taken.length }, null, 1)}\n`)
    console.log(`Saved ${taken.length} imports past the kit.`)
  } else if (process.argv.includes('--check')) {
    if (before === null) { console.error(`There is no saved count at ${baseline}.`); process.exit(1) }
    if (taken.length > before) {
      console.error(`${more} Take ${taken.length - before} or more from the kits ('@/kit/UIKit' and its four siblings): the same command without --check lists the ${known.length} that the kit already has. If the kit lacks the piece and a second tab could use it, add it there (docs/personal-tabs/KIT.md). Do not raise the number.`)
    } else if (taken.length < before) {
      writeFileSync(baseline, `${JSON.stringify({ pastTheKit: taken.length }, null, 1)}\n`)
      console.log(`Saved lower: ${taken.length} imports past the kit, down from ${before}. Commit ${relative('', baseline)} with your change.`)
    }
    process.exitCode = taken.length > before ? 1 : 0
  } else {
    for (const { file, module, inKit } of known) console.log(`${file}  ${inKit.join(', ')}  (${module})`)
    console.log(`${taken.length} imports past the kit; the kit already has ${known.length} of them, listed above.`)
  }
}
