// The five kits, and which piece each has, read from their files: for the scripts and tests that must know.

import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

export const KIT_IMPORT = '@/kit'
/** Where the kit was first. The files there hand it on, for good: people's own tabs import from it. */
export const FIRST_KIT_IMPORT = '@/components/kit'
/** In the order a file imports them. */
export const KITS = ['UIKit', 'DataKit', 'DocumentKit', 'ServiceKit', 'AIKit']
const FOLDER = join(dirname(fileURLToPath(import.meta.url)), '../src/kit')

/** The names a file hands on: `export { a, b as c } from`, `export * as d from`. */
export function handedOn(text) {
  return ts.createSourceFile('kit.ts', text, ts.ScriptTarget.Latest, true).statements.flatMap((node) => {
    if (!ts.isExportDeclaration(node) || !node.exportClause) return []
    return ts.isNamespaceExport(node.exportClause) ? [node.exportClause.name.text] : node.exportClause.elements.map((one) => one.name.text)
  })
}

/** `Map(name → kit)`. A kit that is not there has nothing. */
export function kitOfNames(folder = FOLDER) {
  const found = new Map()
  for (const kit of KITS) {
    const file = join(folder, `${kit}.ts`)
    for (const name of existsSync(file) ? handedOn(readFileSync(file, 'utf-8')) : []) {
      if (found.has(name)) throw new Error(`${name} is in ${found.get(name)} and in ${kit}. A piece is in one kit.`)
      found.set(name, kit)
    }
  }
  return found
}
