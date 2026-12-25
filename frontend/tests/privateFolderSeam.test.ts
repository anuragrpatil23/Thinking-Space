import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { slashPathBlock } from './helpers/slashPathBlock'

// The owner's private folder (personal_extension/thinkingspace-personal) and a
// person's own tabs (personal_extension/my-tabs) are separate repositories
// that most checkouts do not have. Public code must reach them only through a
// lookup on disk (`import.meta.glob`), never a plain import: one plain import
// and the app no longer starts for anyone without the folder.

const SRC = join(__dirname, '../src')
const ABSENT = ['personal_extension/thinkingspace-personal', 'personal_extension/my-tabs']

function sourceFiles(dir: string): string[] {
  const out: string[] = []
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    const rel = slashPathBlock(SRC, full)
    if (ABSENT.some(folder => rel === folder || rel.startsWith(`${folder}/`))) continue
    if (statSync(full).isDirectory()) out.push(...sourceFiles(full))
    else if (/\.(ts|tsx)$/.test(name)) out.push(full)
  }
  return out
}

describe('folders that may be absent', () => {
  it('are never imported directly by public code', () => {
    const offenders: string[] = []
    for (const file of sourceFiles(SRC)) {
      const lines = readFileSync(file, 'utf-8').split('\n')
      lines.forEach((line, index) => {
        if (/^\s*\/\//.test(line)) return
        if (/(from|import)\s*\(?\s*['"][^'"]*(thinkingspace-personal|my-tabs)\//.test(line)) {
          offenders.push(`${slashPathBlock(SRC, file)}:${index + 1}`)
        }
      })
    }
    expect(offenders).toEqual([])
  })
})
