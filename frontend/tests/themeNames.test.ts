// @vitest-environment jsdom
import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { appCss, appCssFiles } from './appCss'
import { themePictureBlock } from '@/components/lego_blocks/units/settingsThemePreviewPaletteBlock'
import { applyResolvedColorModeOrch, applyUIThemeOrch } from '@/services/orchestrators/uiThemeOrch'
import { ALWAYS_DARK_THEMES_BLOCK, UI_THEME_OPTIONS_BLOCK } from '@/services/lego_blocks/units/uiThemeBlock'

// A theme is one file, src/themes/named/<id>.css, that gives every name a value, light and dark
// (docs/reference/blocks/themes.md). A name it left out used to fall back to Classic's grey
// without a word: Kraft's page and lines were neutral greys for weeks (2026-12-22).

const src = resolve(__dirname, '../src')
const read = (file: string) => readFileSync(resolve(src, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
const files = readdirSync(resolve(src, 'themes/named')).filter(file => file.endsWith('.css'))
const ids = UI_THEME_OPTIONS_BLOCK.map(option => option.id as string)
const ONE_LOOK = [...ALWAYS_DARK_THEMES_BLOCK] as string[]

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
    const selection = [...read('themes/selection.css').matchAll(/([^{};]+)\{/g)].map(rule => rule[1].trim().replace(/\s+/g, ' ')).filter(rule => rule.startsWith(':root') && /\.ltm-(tile|picked)/.test(rule))
    const inside = [".dark[data-selection='white'] .ltm-tile", ".dark[data-selection='white'] .ltm-tile > *", ...selection, '.dark .ltm-popover', "[data-ltm-window='dark'] .ltm-window-part :is(.ltm-tile, .ltm-popover)", "[data-ltm-window='dark'] .ltm-window-part .ltm-popover, [data-ltm-window='dark'] .ltm-window-part .ltm-tile > *"]
    const found: string[] = []
    for (const { name: file, text } of appCssFiles().filter(({ name }) => !name.startsWith('themes/named/'))) {
      for (const rule of text.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{};]+)\{([^{}]*)\}/g)) {
        if (inside.includes(rule[1].trim().replace(/\s+/g, ' '))) continue
        // The device's own "Increase contrast" and "Reduce transparency" say some of them again, for every theme (tests/contrastSetting.test.ts)
        if (file === 'themes/contrast.css' && rule[1].trim().split(',\n').every(one => /^html\[data-ltm-(contrast='more'|solid)\]/.test(one.trim()))) continue
        for (const [, name] of rule[2].matchAll(/(--[\w-]+):/g)) if (every.includes(name)) found.push(`${file}: ${rule[1].trim()} ${name}`)
      }
    }
    expect(found).toEqual([])
  })

  // Tailwind makes no class for a colour it does not know, and says nothing: the words then take the colour
  // around them. In the charts' hover card that was black on dark grey (2026-12-25).
  it('have every text colour that is asked for', () => {
    const config = readFileSync(resolve(src, '../tailwind.config.js'), 'utf8')
    const known = new Set([...config.matchAll(/--([\w-]+-foreground)\b|colour\('([\w-]+-foreground)'\)/g)].map(match => match[1] ?? match[2]).concat([...appCss().matchAll(/--([\w-]+-foreground):/g)].map(match => match[1])))
    expect(known.size).toBeGreaterThan(5)
    const missing: string[] = []
    for (const file of readdirSync(src, { recursive: true, encoding: 'utf8' }).filter(name => /\.tsx?$/.test(name))) {
      for (const [asked, name] of readFileSync(resolve(src, file), 'utf8').matchAll(/(?:\b(?:text|bg|fill|stroke)-|var\(--)([a-z]+(?:-[a-z]+)*-foreground)\b/g)) if (!known.has(name)) missing.push(`${file}: ${asked}`)
    }
    expect(missing).toEqual([])
  })

  it('are what their pictures in Settings are painted with', () => {
    for (const { id } of UI_THEME_OPTIONS_BLOCK) {
      for (const paint of Object.values(themePictureBlock(id))) {
        const used = [...paint.matchAll(/var\(--([\w-]+)\)/g)].map(match => `--${match[1]}`)
        expect(used.length).toBeGreaterThan(0)
        expect(used.filter(name => !every.includes(name))).toEqual([])
      }
    }
    const settings = readFileSync(resolve(src, 'components/lego_blocks/integrations/SettingsAppearanceSectionBlock.tsx'), 'utf8')
    expect(settings).toContain('data-ltm-theme={themeId}')
  })

  it('with a dark window by day say so to the app, and only then', () => {
    for (const { id } of UI_THEME_OPTIONS_BLOCK) {
      applyUIThemeOrch(id)
      const css = read(`themes/named/${id}.css`)
      for (const mode of ['light', 'dark'] as const) {
        applyResolvedColorModeOrch(mode)
        const lit = mode === 'light' && css.includes(':not(.dark) .ltm-window-part')
        expect(document.documentElement.getAttribute('data-ltm-window'), `${id}, ${mode}`).toBe(lit ? 'dark' : null)
      }
    }
  })

  it('leave no fixed grey in the shell: scrollbars, guides, icons', () => {
    const greys: string[] = []
    for (const rule of appCss().matchAll(/([^{};]+)\{([^{}]*)\}/g)) {
      if (!/\.ltm-(app-shell|shell|explorer|thinking-space|sidebar|tab)/.test(rule[1])) continue
      for (const line of rule[2].split(';')) {
        if (/shadow|gradient|mask|highlight/.test(line)) continue // light and shade, not a surface
        for (const [, r, g, b] of line.matchAll(/rgba?\((\d+)[, ]+(\d+)[, ]+(\d+)/g)) if (Math.max(+r, +g, +b) - Math.min(+r, +g, +b) < 12) greys.push(`${rule[1].trim()}: ${line.trim()}`)
      }
    }
    expect(greys).toEqual([])
  })

  it('never name the Mac app, nor another theme', () => {
    for (const file of files) {
      const css = read(`themes/named/${file}`)
      expect(css).not.toContain('data-ltm-surface')
      expect([...new Set([...css.matchAll(/data-ltm-theme='(\w+)'/g)].map(match => match[1]))]).toEqual([file.replace('.css', '')])
    }
  })
})
