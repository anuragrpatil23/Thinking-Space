import { existsSync, readFileSync } from 'fs'
import { dirname, resolve } from 'path'
import { expect, it } from 'vitest'
import ts from 'typescript'

// Opening a plain note loads everything MarkdownDocumentBlock reaches through
// static imports. One careless import of a canvas or PDF file there puts
// megabytes back in front of every note, and nothing on screen says so.
const SRC = resolve(__dirname, '../src')
const HEAVY = /^(@excalidraw\/|react-pdf|pdfjs-dist|@codemirror\/|@uiw\/|react-datasheet-grid)/

function staticImports(file: string): string[] {
  const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, false, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
  return source.statements.flatMap((node) => {
    if (ts.isImportDeclaration(node)) {
      const clause = node.importClause
      const named = clause?.namedBindings
      const onlyTypes = clause?.isTypeOnly
        || (!!clause && !clause.name && !!named && ts.isNamedImports(named) && named.elements.length > 0 && named.elements.every((e) => e.isTypeOnly))
      return onlyTypes ? [] : [(node.moduleSpecifier as ts.StringLiteral).text]
    }
    if (ts.isExportDeclaration(node) && node.moduleSpecifier && !node.isTypeOnly) return [(node.moduleSpecifier as ts.StringLiteral).text]
    return []
  })
}

function resolveLocal(from: string, spec: string): string | null {
  const base = spec.startsWith('@/') ? resolve(SRC, spec.slice(2)) : resolve(dirname(from), spec)
  return [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`].find((p) => /\.tsx?$/.test(p) && existsSync(p)) ?? null
}

it('a plain note loads no canvas, PDF, spreadsheet or editor library', () => {
  const start = resolve(SRC, 'components/lego_blocks/integrations/MarkdownDocumentBlock.tsx')
  const cameFrom = new Map<string, string | null>([[start, null]])
  const found: string[] = []
  for (const file of cameFrom.keys()) {
    for (const spec of staticImports(file)) {
      if (HEAVY.test(spec)) {
        const chain = [spec]
        for (let at: string | null = file; at; at = cameFrom.get(at) ?? null) chain.unshift(at.slice(SRC.length + 1))
        found.push(chain.join(' -> '))
      } else if (spec.startsWith('.') || spec.startsWith('@/')) {
        const next = resolveLocal(file, spec)
        if (next && !cameFrom.has(next)) cameFrom.set(next, file)
      }
    }
  }
  expect(cameFrom.size).toBeGreaterThan(50)
  expect(found).toEqual([])
})
