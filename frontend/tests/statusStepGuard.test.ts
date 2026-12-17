import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

// UI-STYLES.md, "the four steps of a status": the plain step is for text on the page.
// A fill, line or ring takes -vivid (with an alpha) or -solid (opaque). The plain step
// is a darker shade, so a fill on it turns a pale amber pill burnt orange (2026-12-17).
const PLAIN_STEP_FILL = /(?<![\w-])(?:[\w-]+:)*(?:bg|border|ring|divide|from|via|to)-(?:success|warning|info|destructive)\/(?:\d+|\[[^\]]+\])/g

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name.startsWith('.')) continue
    const path = join(dir, name)
    if (statSync(path).isDirectory()) sourceFiles(path, out)
    else if (/\.tsx?$/.test(name) && !name.includes('.test.')) out.push(path)
  }
  return out
}

describe('status colour steps', () => {
  it('no fill, line or ring uses the plain (text) step of a status colour', () => {
    const offenders = sourceFiles(join(__dirname, '..', 'src')).flatMap((file) =>
      (readFileSync(file, 'utf8').match(PLAIN_STEP_FILL) ?? []).map((cls) => `${file.split('/src/')[1]}: ${cls}`))
    expect(offenders).toEqual([])
  })
})
