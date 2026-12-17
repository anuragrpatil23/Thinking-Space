import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { UI_THEME_OPTIONS_BLOCK } from '@/services/lego_blocks/units/uiThemeBlock'

// Contrast of the named colours, worked out from the theme files in every
// theme and mode. It resolves the same cascade the app uses: the base tokens,
// then `.dark`, then the theme, then the theme in dark (docs/contracts/UI-STYLES.md).

type Rgb = [number, number, number]
type Vars = Map<string, string>

const src = resolve(__dirname, '../src')
const themeFiles = readdirSync(resolve(src, 'themes')).filter(name => name !== 'obsidian-cupertino.css').map(name => `themes/${name}`)
const css = ['index.css', ...themeFiles]
  .map(file => readFileSync(resolve(src, file), 'utf8'))
  .join('\n')
  .replace(/\/\*[\s\S]*?\*\//g, '')

/** Every `--name: value` in rules whose selector list holds one of `selectors`. */
function declared(selectors: string[]): Array<[string, string]> {
  const found: Array<[string, string]> = []
  for (const rule of css.matchAll(/([^{};]+)\{([^{}]*)\}/g)) {
    const names = rule[1].split(',').map(name => name.trim().replace(/\s+/g, ' '))
    if (!names.some(name => selectors.includes(name))) continue
    for (const line of rule[2].matchAll(/(--[\w-]+):\s*([^;]+);/g)) found.push([line[1], line[2].trim()])
  }
  return found
}

function varsFor(theme: string, dark: boolean): Vars {
  const vars: Vars = new Map(declared([':root']))
  const add = (selectors: string[]) => declared(selectors).forEach(([name, value]) => vars.set(name, value))
  if (dark) add(['.dark'])
  add([`html[data-ltm-theme='${theme}']`])
  if (!dark) add([`html[data-ltm-theme='${theme}']:not(.dark)`])
  if (dark) add([`html.dark[data-ltm-theme='${theme}']`])
  add([`[data-ltm-theme='${theme}'] .ltm-app-shell`])
  if (dark) add([`.dark[data-ltm-theme='${theme}'] .ltm-app-shell`])
  return vars
}

/** Ink repaints its rail, sidebar and page in place. */
function inkShell(vars: Vars): Vars {
  const shell = new Map(vars)
  declared(["[data-ltm-theme='ink'] .ltm-shell-nav-surface"]).forEach(([name, value]) => shell.set(name, value))
  return shell
}

function triple(vars: Vars, name: string): string {
  let value = vars.get(name) ?? ''
  for (let i = 0; i < 5; i += 1) {
    const ref = /^var\((--[\w-]+)(?:,\s*(.+))?\)$/.exec(value)
    if (!ref) return value
    value = vars.get(ref[1]) ?? ref[2] ?? ''
  }
  return value
}

function rgb(vars: Vars, name: string): Rgb {
  const hex = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(triple(vars, name))
  if (hex) return [1, 2, 3].map(i => parseInt(hex[i], 16) / 255) as Rgb
  const match = /^(?:hsl\()?([\d.]+) ([\d.]+)% ([\d.]+)%\)?$/.exec(triple(vars, name))
  if (!match) throw new Error(`${name} is not an H S% L% colour: "${triple(vars, name)}"`)
  const [h, s, l] = [Number(match[1]), Number(match[2]) / 100, Number(match[3]) / 100]
  const f = (n: number) => {
    const k = (n + h / 30) % 12
    return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))
  }
  return [f(0), f(8), f(4)]
}

const over = (top: Rgb, alpha: number, under: Rgb): Rgb => top.map((c, i) => c * alpha + under[i] * (1 - alpha)) as Rgb

function luminance(colour: Rgb): number {
  const [r, g, b] = colour.map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

/** What macOS fills a selected row with, for each accent in System Settings. */
const MAC_ACCENTS = {
  light: { blue: '#0064e1', purple: '#7d2a7e', pink: '#d93b86', red: '#c4262b', orange: '#d96b0a', yellow: '#e1ac15', green: '#4da033', graphite: '#808080' },
  dark: { blue: '#0059d1', purple: '#803482', pink: '#c93379', red: '#d13539', orange: '#c96003', yellow: '#d19e00', green: '#43932a', graphite: '#7a7a7a' },
}
const OWN_PICKS = { 'bright yellow': '#ffd60a', 'old pink': '#c73773', navy: '#101a4d', black: '#000000', white: '#ffffff' }

/** Björn Ottosson's matrices: https://bottosson.github.io/posts/oklab/ */
function toOklch(colour: Rgb): [number, number, number] {
  const [r, g, b] = colour.map(c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, Math.hypot(a, bb), Math.atan2(bb, a) * 180 / Math.PI]
}

/** Cut to sRGB, as Chromium does with what the screen cannot show. */
function fromOklch([L, c, h]: [number, number, number]): Rgb {
  const [a, b] = [c * Math.cos(h * Math.PI / 180), c * Math.sin(h * Math.PI / 180)]
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map(v => Math.min(1, Math.max(0, v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055))) as Rgb
}

// Ink is dark whatever the colour mode (DARK_THEMES in uiThemeOrch).
const CASES = UI_THEME_OPTIONS_BLOCK.flatMap(({ id }) => (id === 'ink' ? [true] : [false, true]).map(dark => ({ theme: id, dark })))

describe.each(CASES)('$theme, dark: $dark', ({ theme, dark }) => {
  const page = varsFor(theme, dark)
  const grounds = theme === 'ink' ? [page, inkShell(page)] : [page]

  it('text is at least 4.5:1 on every surface it sits on', () => {
    const low: string[] = []
    for (const vars of grounds) {
      const rail = theme === 'classic' ? [] : ['--ltm-shell-surface-bg', '--ltm-shell-surface-muted-bg']
      for (const surface of ['--background', '--card', '--ground', '--sheet', '--raised', '--selected-quiet', ...rail]) {
        for (const text of ['--foreground', '--muted-foreground', '--info', '--success', '--warning', '--destructive']) {
          if (['--raised', '--selected-quiet'].includes(surface) && text !== '--foreground') continue
          if (rail.includes(surface) && !text.endsWith('foreground')) continue
          const ratio = contrast(rgb(vars, text), rgb(vars, surface))
          if (ratio < 4.5) low.push(`${text} on ${surface}: ${ratio.toFixed(2)}`)
        }
      }
      for (const [text, fill] of [['--primary-foreground', '--primary'], ['--ink-foreground', '--ink'], ['--accent-foreground', '--accent']]) {
        const ratio = contrast(rgb(vars, text), rgb(vars, fill))
        if (ratio < 4.5) low.push(`${text} on ${fill}: ${ratio.toFixed(2)}`)
      }
      // The quiet text of a selected row is the foreground at 75%.
      for (const name of ['--raised', '--selected-quiet']) {
        const fill = rgb(vars, name)
        const quiet = contrast(over(rgb(vars, '--foreground'), 0.75, fill), fill)
        if (quiet < 4.5) low.push(`quiet text on ${name}: ${quiet.toFixed(2)}`)
      }
      // The Feed's list: a row under the pointer, the AI mark on a picked row, a filter that is on.
      const card = rgb(vars, '--card')
      const pale = (tone: string, ground: Rgb): [string, number] => [tone, contrast(rgb(vars, `--${tone}-strong`), over(rgb(vars, `--${tone}-vivid`), 0.15, ground))]
      const hovered = over(rgb(vars, '--muted'), 0.6, card)
      for (const [name, ratio] of [
        ['a hovered row', contrast(rgb(vars, '--muted-foreground'), hovered)] as [string, number],
        pale('info', card), pale('tone-violet', card), pale('tone-violet', rgb(vars, '--selected-quiet')),
      ]) if (ratio < 4.5) low.push(`${name}: ${ratio.toFixed(2)}`)
    }
    expect(low).toEqual([])
  })

  it('the focus ring is at least 3:1', () => {
    const low: string[] = []
    for (const vars of grounds) {
      for (const [mark, surface] of [
        ['--ring', '--background'], ['--ring', '--card'], ['--ring', '--ground'], ['--ring', '--raised'], ['--ring', '--selected-quiet'],
      ]) {
        const ratio = contrast(rgb(vars, mark), rgb(vars, surface))
        if (ratio < 3) low.push(`${mark} on ${surface}: ${ratio.toFixed(2)}`)
      }
    }
    expect(low).toEqual([])
  })

  // By day the raised surface is told by its shadow; in the dark only the fill does it.
  it('what is selected stands out from what it lies on', () => {
    const low: string[] = []
    for (const vars of grounds) {
      const pairs: Array<[string, string, number]> = [['--selected-quiet', '--card', 1.12]]
      if (dark) pairs.push(['--raised', '--background', 1.5])
      for (const [fill, ground, least] of pairs) {
        const ratio = contrast(rgb(vars, fill), rgb(vars, ground))
        if (ratio < least) low.push(`${fill} on ${ground}: ${ratio.toFixed(2)}`)
      }
    }
    expect(low).toEqual([])
  })

  // By day the tile is white on near white, so its hairline is what shows it: it has to
  // stand out from the ground at least as much as Moon's does (1.2, worked out below).
  it('the selected tile of the rail and the sidebars has an edge that shows, and its quiet text reads', () => {
    const low: string[] = []
    for (const vars of grounds) {
      const tile = rgb(vars, '--raised')
      const quiet = contrast(over(rgb(vars, '--foreground'), 0.75, tile), tile)
      if (quiet < 4.5) low.push(`quiet text: ${quiet.toFixed(2)}`)
      const shadow = vars.get('--shadow-picked-row') === 'var(--shadow-picked)' ? vars.get('--shadow-picked')! : vars.get('--shadow-picked-row')!
      const edge = /^0 0 0 0\.5px rgba\((\d+), (\d+), (\d+), ([\d.]+)\)/.exec(shadow)
      const ground = rgb(vars, '--background')
      const shows = edge && !dark
        ? contrast(over([1, 2, 3].map(i => Number(edge[i]) / 255) as Rgb, Number(edge[4]), ground), ground)
        : contrast(tile, ground)
      if (shows < 1.2) low.push(`tile on its ground: ${shows.toFixed(2)}`)
    }
    expect(low).toEqual([])
  })

  it('a menu stands out from the page in the dark, and its text reads', () => {
    if (!dark) return
    const low: string[] = []
    for (const vars of grounds) {
      const menu = rgb(vars, '--popover')
      // The hairline around it: white at 14% (--shadow-menu).
      expect(vars.get('--shadow-menu')).toContain('0 0 0 1px rgba(255, 255, 255, 0.14)')
      for (const page of ['--background', '--card']) {
        const under = rgb(vars, page)
        const surface = contrast(menu, under)
        const edge = contrast(over([1, 1, 1], 0.14, under), under)
        if (surface < 1.15) low.push(`menu on ${page}: ${surface.toFixed(2)}`)
        if (edge < 1.3) low.push(`edge on ${page}: ${edge.toFixed(2)}`)
      }
      // In a menu the destructive text is its stronger step (themes/popover.css).
      for (const text of ['--foreground', '--muted-foreground', '--destructive-strong']) {
        const ratio = contrast(rgb(vars, text), menu)
        if (ratio < 4.5) low.push(`${text} in a menu: ${ratio.toFixed(2)}`)
      }
      if (contrast(rgb(vars, '--raised'), menu) < 1.2) low.push('a hovered row in a menu')
    }
    expect(low).toEqual([])
  })

  it('a number in the explorer reads on its pale disc', () => {
    const low: string[] = []
    for (const vars of grounds) {
      for (const surface of ['--background', ...(theme === 'classic' ? [] : ['--ltm-shell-surface-bg', '--ltm-shell-surface-muted-bg'])]) {
        const disc = over(rgb(vars, '--foreground'), 0.1, rgb(vars, surface))
        const ratio = contrast(over(rgb(vars, '--foreground'), 0.8, disc), disc)
        if (ratio < 4.5) low.push(`number on ${surface}: ${ratio.toFixed(2)}`)
      }
    }
    expect(low).toEqual([])
  })

  it("the explorer's open file reads in any colour picked for it", () => {
    const low: string[] = []
    const number = (name: string) => {
      const value = Number(page.get(name))
      expect(value, name).toBeGreaterThan(0)
      return value
    }
    expect(page.get('--selected-accent')).toContain('oklch(from')
    const limit = (name: string) => /(min|max)\(l, ([\d.]+)\)/.exec(page.get(name)!)
    const clampL = (l: number, rule: RegExpExecArray | null) => (rule ? Math[rule[1] as 'min' | 'max'](l, Number(rule[2])) : l)
    for (const [name, hue] of Object.entries({ ...MAC_ACCENTS[dark ? 'dark' : 'light'], ...OWN_PICKS })) {
      const picked = [1, 3, 5].map(i => parseInt(hue.slice(i, i + 2), 16) / 255) as Rgb
      const [l, c, h] = toOklch(picked)
      const leaning = h + 16 * Math.max(0, Math.cos((h - 52) * Math.PI / 180)) ** 24
      const row = fromOklch([number('--selected-accent-l'), Math.min(c, number('--selected-accent-c')), leaning])
      const disc = fromOklch([clampL(l, limit('--selected-accent-solid')), c, h])
      const digit: Rgb = luminance(disc) < 0.179 ? [1, 1, 1] : [0, 0, 0]
      const icon = fromOklch([clampL(l, limit('--selected-accent-icon')), c, h])
      for (const [what, ratio, least] of [
        ['name', contrast(rgb(page, '--foreground'), row), 4.5],
        ['number', contrast(digit, disc), 4.5],
        ['icon', contrast(icon, row), 3],
      ] as Array<[string, number, number]>) if (ratio < least) low.push(`${what} on ${name}: ${ratio.toFixed(2)}`)
      // Never a solid bar, and a grey stays grey.
      if (dark ? luminance(row) > 0.12 : luminance(row) < 0.6) low.push(`${name} is too strong: ${luminance(row).toFixed(2)}`)
      if (c < 0.01 && Math.max(...row) - Math.min(...row) > 0.02) low.push(`${name} is not grey`)
    }
    expect(low).toEqual([])
  })

  it('the open file reads where the browser cannot make that colour', () => {
    const low: string[] = []
    for (const [name, hue] of Object.entries(MAC_ACCENTS[dark ? 'dark' : 'light'])) {
      const picked = [1, 3, 5].map(i => parseInt(hue.slice(i, i + 2), 16) / 255) as Rgb
      const fill = dark ? 0.34 : 0.16
      const row = over(picked, fill, rgb(page, '--background'))
      const ratio = contrast(rgb(page, '--foreground'), over(picked, fill, row))
      if (ratio < 4.5) low.push(`number on ${name}: ${ratio.toFixed(2)}`)
    }
    expect(low).toEqual([])
  })
})
