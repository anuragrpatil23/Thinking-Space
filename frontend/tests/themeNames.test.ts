import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { UI_THEME_OPTIONS_BLOCK } from '@/services/lego_blocks/units/uiThemeBlock'

// A theme is one file, src/themes/named/<id>.css, that gives every name a value, light and dark
// (docs/reference/blocks/themes.md). A name it left out used to fall back to Classic's grey
// without a word: Kraft's page and lines were neutral greys for weeks (2026-12-22).

const src = resolve(__dirname, '../src')
const read = (file: string) => readFileSync(resolve(src, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
const files = readdirSync(resolve(src, 'themes/named')).filter(file => file.endsWith('.css'))
const ids = UI_THEME_OPTIONS_BLOCK.map(option => option.id as string)
/** One look whatever the colour mode (DARK_THEMES in uiThemeOrch.ts). */
const ONE_LOOK = ['ink']

/** What the rule with exactly this selector in its list sets. */
function names(css: string, selector: string): string[] {
  for (const rule of css.matchAll(/([^{};]+)\{([^{}]*)\}/g)) {
    if (rule[1].split(',').map(one => one.trim()).includes(selector)) return [...rule[2].matchAll(/(--[\w-]+):/g)].map(match => match[1])
  }
  return []
}

const looks = (id: string) => {
  const own = `[data-ltm-theme='${id}']`
  return ONE_LOOK.includes(id) ? [own] : [`${own}:not(.dark)`, `.dark${own}`]
}
const every = names(read('themes/named/classic.css'), "[data-ltm-theme='classic']:not(.dark)")

describe('the themes', () => {
  it('are one file each, in the list and in index.css', () => {
    expect(files.map(file => file.replace('.css', '')).sort()).toEqual([...ids].sort())
    const index = read('index.css')
    for (const file of files) expect(index).toContain(`@import "./themes/named/${file}"`)
  })

  it.each(ids.flatMap(id => looks(id).map(look => ({ id, look }))))('$look gives every name a value, once', ({ id, look }) => {
    expect(every.length).toBeGreaterThan(35)
    expect(names(read(`themes/named/${id}.css`), look).sort()).toEqual([...every].sort())
  })

  it('are the only place that sets those names', () => {
    // Where a name is turned on purpose, for what lies inside: a selected tile, a menu.
    const inside = ['.dark .ltm-tile', '.dark .ltm-tile > *', '.dark .ltm-popover']
    const found: string[] = []
    for (const file of ['index.css', ...readdirSync(resolve(src, 'themes')).filter(name => name.endsWith('.css')).map(name => `themes/${name}`)]) {
      for (const rule of read(file).matchAll(/([^{};]+)\{([^{}]*)\}/g)) {
        if (inside.includes(rule[1].trim())) continue
        for (const [, name] of rule[2].matchAll(/(--[\w-]+):/g)) if (every.includes(name)) found.push(`${file}: ${rule[1].trim()} ${name}`)
      }
    }
    expect(found).toEqual([])
  })

  it('never name the Mac app, nor another theme', () => {
    for (const file of files) {
      const css = read(`themes/named/${file}`)
      expect(css).not.toContain('data-ltm-surface')
      expect([...new Set([...css.matchAll(/data-ltm-theme='(\w+)'/g)].map(match => match[1]))]).toEqual([file.replace('.css', '')])
    }
  })
})
