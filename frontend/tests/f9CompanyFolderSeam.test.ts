import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'
import { f9CompanyFolderBlock, f9CompanyRelativeFolderBlock } from '@/personal_extension/services/lego_blocks/units/f9CompanyFolderBlock'

// A tracked company's folder in F9 is made in one place, f9CompanyFolderBlock. Before it, about 40 places
// wrote `${executionRoot}/${ticker}` by hand, so moving the companies into F9-execution/companies/ meant
// finding every one (2026-12-18). A path written by hand again would read nothing, or make a company
// folder in the old place, without any error.

const SRC = join(__dirname, '../src/personal_extension')
const HELPER = 'services/lego_blocks/units/f9CompanyFolderBlock.ts'

// A root a company folder hangs off, then a ticker, in a template or a join.
const ROOT = String.raw`(?:executionRoot|trimmedRoot|root|r|trim\(root\)|root\(executionRoot\))`
const TICKER = String.raw`(?:ticker|symbol|t|T|key|n|upper|companyTicker)`
const BY_HAND = [
  new RegExp(String.raw`\$\{[^}]*\b${ROOT}\b[^}]*\}/\$\{[^}]*\b${TICKER}\b`),
  new RegExp(String.raw`join[A-Za-z]*\(\s*(?:params\.|input\.)?${ROOT}\s*,\s*[a-zA-Z.]*\b${TICKER}\b`),
  // Watched companies had folders under market/ until they joined the rest (2026-12-18)
  /\/market\/\$\{/,
  /\(\s*marketRootBlock\([^)]*\)\s*,\s*[a-zA-Z.]*\b(?:ticker|symbol|t|T|MARKET_TICKER)\b/,
  /\$\{marketRootBlock\([^)]*\)\}\/\$\{/,
]

function sourceFiles(dir: string): string[] {
  if (!existsSync(dir)) return []
  const out: string[] = []
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (name === 'node_modules' || name === 'tests' || name.startsWith('.')) continue
    if (statSync(full).isDirectory()) out.push(...sourceFiles(full))
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(full)
  }
  return out
}

describe('F9 company folders', () => {
  it('sit under F9-execution/companies', () => {
    expect(f9CompanyFolderBlock('acceleration_core/F9/F9-execution/', 'aapl')).toBe('acceleration_core/F9/F9-execution/companies/AAPL')
    expect(f9CompanyRelativeFolderBlock('brkb')).toBe('companies/BRKB')
  })

  it('are only ever made by f9CompanyFolderBlock', () => {
    const offenders: string[] = []
    for (const file of sourceFiles(SRC)) {
      const rel = relative(SRC, file)
      if (rel === HELPER) continue
      readFileSync(file, 'utf-8').split('\n').forEach((line, index) => {
        if (/^\s*(\/\/|\*)/.test(line) || line.includes('f9Company')) return
        if (BY_HAND.some(pattern => pattern.test(line))) offenders.push(`${rel}:${index + 1}`)
      })
    }
    expect(offenders).toEqual([])
  })
})
