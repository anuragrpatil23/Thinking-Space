import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
// @ts-expect-error plain ES module script, no type declarations
import { BASELINE, KINDS, countStyleDrift, handMadeButtons, paletteFiles } from '../scripts/style-drift.mjs'

// Styling that bypasses the app's named styles (fixed greys, pixel font sizes,
// palette status colours, hex values, one-off shadows, buttons made by hand) may only go down. The
// baseline is today's count per file; a new file starts at zero. When a count
// falls, the baseline is tightened so it cannot creep back up.
// Contract: docs/contracts/UI-STYLES.md.

type Counts = Record<string, Record<string, number>>

const current: Counts = countStyleDrift()
const baseline: Counts = existsSync(BASELINE) ? JSON.parse(readFileSync(BASELINE, 'utf-8')) : {}
const kinds = Object.keys(KINDS as Record<string, unknown>)

function compare(pick: (now: number, before: number) => boolean): string[] {
  const out: string[] = []
  const files = new Set([...Object.keys(current), ...Object.keys(baseline)])
  for (const file of [...files].sort()) {
    for (const kind of kinds) {
      const now = current[file]?.[kind] ?? 0
      const before = baseline[file]?.[kind] ?? 0
      if (pick(now, before)) out.push(`${file}: ${kind} ${before} → ${now}`)
    }
  }
  return out
}

describe('style drift', () => {
  it('knows a button made by hand from a row, a tab and the shared one', () => {
    const count = handMadeButtons as (text: string) => number
    expect(count('<button onClick={() => go()} className="rounded-md px-2 py-1">Go</button>')).toBe(1)
    expect(count("const LOOK = 'rounded-md p-1.5'\n<button className={LOOK}><X /></button>")).toBe(1)
    expect(count('<button className="w-full rounded-lg px-2 text-left">A row</button>')).toBe(0)
    expect(count('<button role="tab" className="rounded-md px-2">A tab</button>')).toBe(0)
    expect(count('<Button size="sm">Go</Button> // <button className="rounded-md px-2">')).toBe(0)
  })

  it('has a baseline', () => {
    expect(existsSync(BASELINE)).toBe(true)
  })

  it('adds no styling that bypasses the named styles', () => {
    const rose = compare((now, before) => now > before)
    const hint = (KINDS as Record<string, { instead: string }>)
    expect(
      rose,
      `Use the named styles instead (docs/contracts/UI-STYLES.md):\n${kinds.map(k => `  ${k}: ${hint[k].instead}`).join('\n')}`,
    ).toEqual([])
  })

  it('names every palette file in the contract', () => {
    const contract = readFileSync(new URL('../../docs/contracts/UI-STYLES.md', import.meta.url), 'utf-8')
    const unnamed = (paletteFiles() as string[]).filter(file => !contract.includes(file.split('/').pop()!))
    expect(unnamed, 'A palette file is an exception: list it in docs/contracts/UI-STYLES.md with its reason.').toEqual([])
  })

  it('keeps the baseline tight', () => {
    expect(
      compare((now, before) => now < before),
      'Counts fell. Good: run `npm run style:tighten` in frontend/ and commit tests/styleDriftBaseline.json.',
    ).toEqual([])
  })
})
