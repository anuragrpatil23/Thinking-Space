import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// Places stay mounted behind the screen (KeptLayerBlock, switching-places.md), aria-hidden, and
// CSS has no notion of that: a rule on the shell's main that asks `:has(.something)` also finds
// it inside a hidden place. On the iPhone (2026-12-22) a kept Home's backdrop and snap latched
// onto F9's Feed: main lost its top inset, so the Feed's title sat under the clock, and Home's
// `scroll-snap-type: y mandatory` stayed on the one scroller every place shares.

const SRC = join(__dirname, '..', 'src')
const cssFiles = [join(SRC, 'index.css'), ...readdirSync(join(SRC, 'themes')).filter(f => f.endsWith('.css')).map(f => join(SRC, 'themes', f))]
const rules = cssFiles.flatMap(file => {
  const text = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
  return [...text.matchAll(/([^{}]+)\{/g)].map(m => ({ file, selector: m[1].trim() }))
})

/** The argument of each `:has(...)` in a selector, brackets matched. */
function hasArguments(selector: string): string[] {
  const out: string[] = []
  for (let at = selector.indexOf(':has('); at >= 0; at = selector.indexOf(':has(', at + 1)) {
    let depth = 0
    for (let i = at + 4; i < selector.length; i++) {
      if (selector[i] === '(') depth++
      else if (selector[i] === ')' && --depth === 0) { out.push(selector.slice(at + 5, i)); break }
    }
  }
  return out
}

describe("the shell's rules see only the place in front", () => {
  it('a :has() on the shell main looks past hidden places', () => {
    const leaks = rules
      .filter(rule => /\.ltm-(app|shell)-main[^,]*:has\(/.test(rule.selector))
      .flatMap(rule => hasArguments(rule.selector).filter(arg => !arg.includes(":not([aria-hidden='true'] *)")).map(arg => `${rule.selector}  (:has(${arg}))`))
    expect(leaks, "add :not([aria-hidden='true'] *) to what the :has() looks for").toEqual([])
  })

  it('on the iPhone the page scrolls in main, the element each place keeps its position in', () => {
    // usePlaceScrollBlock (AppRoutesBlock) remembers and restores main's scrollTop. That holds
    // only while main is the scroller: no rule may make the document or body scroll instead.
    const main = rules.find(rule => /^\s*\.ltm-app-main\s*$/.test(rule.selector.split(',').slice(-1)[0] ?? ''))
    expect(main, 'a rule for .ltm-app-main').toBeDefined()
    const text = readFileSync(join(SRC, 'index.css'), 'utf8')
    expect(text).toMatch(/\.ltm-app-main\s*\{[^}]*overflow-y-auto/)
    const bodyScroll = rules.filter(rule => /(^|[\s,])(html|body)(\s*[,{]|$)/.test(rule.selector) && /capacitor-ios/.test(rule.selector))
    expect(bodyScroll).toEqual([])
  })
})
