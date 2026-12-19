import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

// A test that loads an orchestrator inside a test or a setup hook pays for loading its whole module
// graph inside that step's time limit. On a busy machine (other sessions, the check's parallel parts)
// that load alone passed the limit, and the test failed for nothing (capabilityRouterOrch, 2026-12-19).
// So an orchestrator a test loads with `await import(...)` is also imported at the top of the file:
// it loads once while the file is collected, where no limit applies, and the import inside the test
// returns at once. Mocks still apply: vi.mock is hoisted above every import (use vi.hoisted for the
// values its factory uses).

const TESTS = path.dirname(fileURLToPath(import.meta.url))
const DYNAMIC = /await import\(\s*'(@\/(?:services\/orchestrators|components\/orchestrators)\/[^']+)'\s*\)/g
const STATIC = /^import\s+'([^']+)'|^import\s[^;'"]*?from\s+'([^']+)'/gm

describe('tests load their orchestrators up front', () => {
  it('every orchestrator loaded inside a test is also imported at the top of its file', () => {
    const late: string[] = []
    for (const name of fs.readdirSync(TESTS)) {
      if (!/\.test\.tsx?$/.test(name)) continue
      const text = fs.readFileSync(path.join(TESTS, name), 'utf8')
      const statics = new Set([...text.matchAll(STATIC)].map(m => m[1] || m[2]))
      for (const m of text.matchAll(DYNAMIC)) if (!statics.has(m[1])) late.push(`${name}: import '${m[1]}' at the top`)
    }
    expect([...new Set(late)]).toEqual([])
  })
})
