#!/usr/bin/env node
// Rewrites a folder's imports from the kit to the five kits by name:
//
//   import { TabPageBlock, tabField } from '@/components/kit'
//     becomes
//   import { TabPageBlock } from '@/kit/UIKit'
//   import { tabField } from '@/kit/DataKit'
//
//   npm run kit:imports -- <folder> [--check]     --check changes nothing and says which files would change
//
// One import for each kit a file uses; types stay types, `as` names and comments stay. A file that is
// right already is left alone, so it can run again and again. What it cannot rewrite (a whole-kit
// `import * as`, an `import()`, a test's stand-in for the kit) is listed, to be done by hand.
// The kit's first address, '@/components/kit', becomes '@/kit' wherever it is written. A file marked
// SECURITY-CRITICAL is left as it is and named: nobody changes those without the owner's yes.

import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { FIRST_KIT_IMPORT, KIT_IMPORT, KITS, kitOfNames } from './kit-names.mjs'

const ONE_LINE = 160
const FIRST_ADDRESS = new RegExp(`${FIRST_KIT_IMPORT}(?![\\w-])`, 'g')
const PROTECTED = /^\/\/.*SECURITY-CRITICAL/m
const ADDRESSES = new Set([KIT_IMPORT, ...KITS.map((kit) => `${KIT_IMPORT}/${kit}`)])

/** Each name inside the braces, with its comments: `above` it, or `beside` it at the end of its line. */
function readNames(text, declaration, source) {
  const list = declaration.importClause.namedBindings.elements
  const lineAt = (place) => source.getLineAndCharacterOfPosition(place).line
  const names = list.map((one) => ({
    name: (one.propertyName ?? one.name).text,
    written: one.propertyName ? `${one.propertyName.text} as ${one.name.text}` : one.name.text,
    isType: declaration.importClause.isTypeOnly || one.isTypeOnly,
    above: [],
    beside: [],
  }))
  for (let at = 0; at <= list.length; at += 1) {
    const from = at === 0 ? list.pos : list[at - 1].end
    const to = at < list.length ? list[at].getStart(source) : declaration.importClause.namedBindings.end - 1
    for (const comment of text.slice(from, to).matchAll(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g)) {
      const endsLineOfPrevious = at > 0 && (at === list.length || lineAt(from + comment.index) === lineAt(from))
      if (endsLineOfPrevious) names[at - 1].beside.push(comment[0])
      else names[at].above.push(comment[0])
    }
  }
  return names
}

function writeImport(address, names, { quote, end, wraps }) {
  const allTypes = names.every((one) => one.isType)
  const word = (one) => (one.isType && !allTypes ? `type ${one.written}` : one.written)
  const head = allTypes ? 'import type' : 'import'
  const tail = `from ${quote}${address}${quote}${end}`
  if (names.some((one) => one.above.length + one.beside.length > 0)) {
    const lines = names.flatMap((one) => [...one.above.map((words) => `  ${words}`), `  ${word(one)},${one.beside.map((words) => ` ${words}`).join('')}`])
    return `${head} {\n${lines.join('\n')}\n} ${tail}`
  }
  const line = `${head} { ${names.map(word).join(', ')} } ${tail}`
  // A file that keeps its imports on one line goes on doing so: no file gets longer than a line for each kit.
  if (!wraps || line.length <= ONE_LINE) return line
  const lines = ['']
  for (const one of names) {
    const at = lines.length - 1
    if (lines[at] && lines[at].length + word(one).length > 110) lines.push(`${word(one)},`)
    else lines[at] += `${lines[at] ? ' ' : ''}${word(one)},`
  }
  return `${head} {\n${lines.map((words) => `  ${words}`).join('\n')}\n} ${tail}`
}

/** `{ text, byHand }`: the file as it should be, and the lines a person has to look at. */
export function rewriteKitImports(written, kitOf, file = 'file.tsx') {
  if (PROTECTED.test(written)) {
    const at = written.split('\n').findIndex((line) => line.search(FIRST_ADDRESS) >= 0)
    return { text: written, byHand: at < 0 ? [] : [at + 1] }
  }
  const text = written.replace(FIRST_ADDRESS, KIT_IMPORT)
  if (!text.includes(KIT_IMPORT)) return { text, byHand: [] }
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true)
  const lineOf = (node) => source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1
  const byHand = []
  const declarations = []
  const visit = (node) => {
    if (ts.isImportDeclaration(node) && ADDRESSES.has(node.moduleSpecifier.text)) {
      const bindings = node.importClause?.namedBindings
      if (bindings && ts.isNamedImports(bindings) && !node.importClause.name) declarations.push(node)
      else byHand.push(lineOf(node))
      return
    }
    // A re-export, an import(), an import type, vi.mock: whatever else names all five at once.
    if (ts.isStringLiteralLike(node) && node.text === KIT_IMPORT) byHand.push(lineOf(node))
    ts.forEachChild(node, visit)
  }
  visit(source)
  if (declarations.length === 0) return { text, byHand }

  const byAddress = new Map()
  for (const one of declarations.flatMap((declaration) => readNames(text, declaration, source))) {
    const kit = kitOf.get(one.name)
    const address = kit ? `${KIT_IMPORT}/${kit}` : KIT_IMPORT
    const there = byAddress.get(address) ?? []
    const same = there.find((other) => other.written === one.written)
    if (same) {
      same.isType &&= one.isType
      same.above.push(...one.above)
      same.beside.push(...one.beside)
    } else there.push(one)
    byAddress.set(address, there)
  }
  const isRight = declarations.length === byAddress.size && declarations.every((declaration) => {
    const address = declaration.moduleSpecifier.text
    return address !== KIT_IMPORT && declaration.importClause.namedBindings.elements.every((one) => `${KIT_IMPORT}/${kitOf.get((one.propertyName ?? one.name).text)}` === address)
  })
  if (isRight) return { text, byHand }
  // Named, but by nobody: the types say so too.
  if (byAddress.has(KIT_IMPORT)) byHand.push(lineOf(declarations[0]))

  const first = declarations[0].getText(source)
  const style = { quote: first.includes('"') ? '"' : "'", end: first.endsWith(';') ? ';' : '', wraps: declarations.some((one) => one.getText(source).includes('\n')) }
  const imports = [...byAddress].sort(([a], [b]) => [...ADDRESSES].indexOf(a) - [...ADDRESSES].indexOf(b)).map(([address, names]) => writeImport(address, names, style)).join('\n')
    // In the file's own line endings.
    .replace(/\r?\n/g, text.includes('\r\n') ? '\r\n' : '\n')
  let out = text
  for (const declaration of [...declarations].reverse()) {
    const from = declaration.getStart(source)
    if (declaration === declarations[0]) out = out.slice(0, from) + imports + out.slice(declaration.end)
    // Its line goes with it, unless something else stands there.
    else out = out.slice(0, from) + out.slice(declaration.end).replace(/^[ \t]*\r?\n/, '')
  }
  return { text: out, byHand }
}

function filesIn(path) {
  if (!statSync(path).isDirectory()) return [path]
  return readdirSync(path).sort().flatMap((name) => (name === 'node_modules' || name.startsWith('.') ? [] : statSync(join(path, name)).isDirectory() || /\.(ts|tsx|mts)$/.test(name) ? filesIn(join(path, name)) : []))
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const only = process.argv.includes('--check')
  const folders = process.argv.slice(2).filter((word) => !word.startsWith('--'))
  if (folders.length === 0) { console.error('Say which folder: npm run kit:imports -- <folder> [--check]'); process.exit(2) }
  const kitOf = kitOfNames()
  let changed = 0
  for (const file of folders.flatMap((folder) => filesIn(resolve(folder)))) {
    const before = readFileSync(file, 'utf-8')
    const { text, byHand } = rewriteKitImports(before, kitOf, file)
    const name = relative(process.cwd(), file)
    for (const line of byHand) console.log(`by hand  ${name}:${line}`)
    if (text === before) continue
    changed += 1
    console.log(`${only ? 'would change' : 'changed'}  ${name}`)
    if (!only) writeFileSync(file, text)
  }
  console.log(`${changed} file${changed === 1 ? '' : 's'} ${only ? 'to change' : 'changed'}.`)
  if (only && changed > 0) process.exitCode = 1
}
