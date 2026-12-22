import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'

// The app is for everyone, so nothing it does or shows may name one person's
// folders. Comments may tell the story of a bug; code, defaults, examples and
// words on screen may not. What one person needs belongs in their vault's
// settings, in their projects, or in their own private folder.

const ROOT = join(__dirname, '..')
const PLACES = ['src', 'electron/src', 'electron/resources/scheduler', 'scripts']
const ABSENT = ['src/personal_extension/thinkingspace-personal', 'src/personal_extension/my-tabs']
const PERSONAL = /acceleration_core|lifeblood_systems|kai-workspace|Long-Term-Memory|patila06|Understanding Myself|What Anurag/

function sourceFiles(dir: string): string[] {
  return readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap(entry => {
    const rel = `${dir}/${entry.name}`
    if (entry.name === 'node_modules' || ABSENT.includes(rel)) return []
    if (entry.isDirectory()) return sourceFiles(rel)
    return /\.(ts|tsx|mjs|js)$/.test(entry.name) ? [join(ROOT, rel)] : []
  })
}

/** Lines whose code, not comments, holds a personal name. */
function personalLines(file: string, text: string): number[] {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true)
  const lines: number[] = []
  const visit = (node: ts.Node) => {
    if (node.getChildCount(source) === 0 && PERSONAL.test(node.getText(source))) {
      lines.push(source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1)
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
  return lines
}

describe('one person’s folder names', () => {
  it('are not in the app’s code', () => {
    const found = PLACES.flatMap(sourceFiles).flatMap(file => {
      const text = readFileSync(file, 'utf-8')
      return PERSONAL.test(text) ? personalLines(file, text).map(line => `${relative(ROOT, file)}:${line}`) : []
    })
    expect(found).toEqual([])
  })

  it('are told apart from comments', () => {
    const text = "// lifeblood_systems\nconst a = 'lifeblood_systems/x'\nconst b = <p>{/* patila06 */}kai-workspace</p>\nconst c = `${a}/patila06`\n"
    expect(personalLines('sample.tsx', text)).toEqual([2, 3, 4])
  })
})
