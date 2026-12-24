import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { getProjectColor } from '@/components/lego_blocks/units/aiActivityColorsBlock'
import { setCachedProjectKeysBlock } from '@/services/lego_blocks/units/projectRegistryBlock'
import { DARK_WINDOW_THEMES_BLOCK, UI_THEME_OPTIONS_BLOCK, type UIThemeId } from '@/services/lego_blocks/units/uiThemeBlock'

// Contrast of the named colours, worked out from the theme files in every
// theme and mode. It resolves the same cascade the app uses: what every theme shares,
// then its dark part, then the theme's own file (docs/reference/blocks/themes.md).

type Rgb = [number, number, number]
type Vars = Map<string, string>

const src = resolve(__dirname, '../src')
const cssIn = (dir: string) => readdirSync(resolve(src, dir)).filter(name => name.endsWith('.css')).map(name => `${dir}/${name}`)
const themeFiles = [...cssIn('themes'), ...cssIn('themes/named')]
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
  const own = `[data-ltm-theme='${theme}']`
  add(theme === 'ink' ? [own] : [dark ? `.dark${own}` : `${own}:not(.dark)`])
  return vars
}

/** Inside a selected tile it is day, also at night: .ltm-tile in the White style gives the names their light values back. */
function tileVars(page: Vars, dark: boolean): Vars {
  if (!dark) return page
  const vars = new Map(page)
  declared([".dark[data-selection='white'] .ltm-tile"]).forEach(([name, value]) => vars.set(name, value))
  return vars
}

/** The rail, the sidebars and the top bar: the page's names, but in a theme with a dark window by day
 *  (Moon) the values its file gives those parts, and the tones' night step (themes/window.css). */
function windowVars(page: Vars, theme: string, dark: boolean): Vars {
  if (dark || !DARK_WINDOW_THEMES_BLOCK.has(theme as UIThemeId)) return page
  const vars = new Map(page)
  const own = declared([`[data-ltm-theme='${theme}']:not(.dark) .ltm-window-part`])
  expect(own.length).toBeGreaterThan(20)
  for (const [name, value] of [...declared(["[data-ltm-window='dark'] .ltm-window-part"]), ...own]) vars.set(name, value)
  return vars
}

/** Ink repaints its rail, sidebar and page in place. */
function inkShell(vars: Vars): Vars {
  const shell = new Map(vars)
  declared(["[data-ltm-theme='ink'] .ltm-shell-nav-surface"]).forEach(([name, value]) => shell.set(name, value))
  return shell
}

/** On what is read, Ink keeps the steps in the note's own quiet slate. */
function onPaper(vars: Vars): Vars {
  const paper = new Map(vars)
  declared(["[data-ltm-theme='ink'] .bg-paper"]).forEach(([name, value]) => paper.set(name, value))
  return paper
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

/** `oklch(from colour bound(l) c h)`: on a wide screen as it is, and cut to what an sRGB one can show. */
function relit(colour: Rgb, bound: (l: number) => number): Rgb[] {
  const [r, g, b] = colour.map(c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  const [l, m, s] = [0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b, 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b, 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b].map(Math.cbrt)
  const L = bound(0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s)
  const [A, B] = [1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s]
  const [x, y, z] = [L + 0.3963377774 * A + 0.2158037573 * B, L - 0.1055613458 * A - 0.0638541728 * B, L - 0.0894841775 * A - 1.291485548 * B].map(c => c ** 3)
  const wide = [4.0767416621 * x - 3.3077115913 * y + 0.2309699292 * z, -1.2684380046 * x + 2.6097574011 * y - 0.3413193965 * z, -0.0041960863 * x - 0.7034186147 * y + 1.707614701 * z]
    .map(c => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055)) as Rgb
  return [wide, wide.map(c => Math.min(1, Math.max(0, c))) as Rgb]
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

/** What a class has at night only (themes/tones.css): `initial` by day, so its fallback counts. */
function nightly(vars: Vars, name: string, byDay: number): number {
  const value = vars.get(name)
  if (!value || value === 'initial') return byDay
  return value.endsWith('%') ? parseFloat(value) / 100 : Number(value)
}

/** `color-mix(in oklab, a share, b)`. */
function mixOklab(a: Rgb, share: number, b: Rgb): Rgb {
  const lab = (colour: Rgb) => { const [l, c, h] = toOklch(colour); return [l, c * Math.cos(h * Math.PI / 180), c * Math.sin(h * Math.PI / 180)] }
  const [l, x, y] = lab(a).map((value, i) => value * share + lab(b)[i] * (1 - share))
  return fromOklch([l, Math.hypot(x, y), Math.atan2(y, x) * 180 / Math.PI])
}

// Ink is dark whatever the colour mode (DARK_THEMES in uiThemeOrch).
const CASES = UI_THEME_OPTIONS_BLOCK.flatMap(({ id }) => (id === 'ink' ? [true] : [false, true]).map(dark => ({ theme: id, dark })))

describe.each(CASES)('$theme, dark: $dark', ({ theme, dark }) => {
  const page = varsFor(theme, dark)
  const grounds = theme === 'ink' ? [page, inkShell(page)] : [page]
  const papers = theme === 'ink' ? grounds.map(onPaper) : grounds

  it('text is at least 4.5:1 on every surface it sits on', () => {
    const low: string[] = []
    for (const vars of grounds) {
      const rail = theme === 'classic' ? [] : ['--panel', '--panel-sunken']
      for (const surface of ['--background', '--card', '--ground', '--sheet', '--paper', '--raised', '--picked', ...rail]) {
        for (const text of ['--foreground', '--muted-foreground', '--info', '--success', '--warning', '--destructive']) {
          if (['--raised', '--picked'].includes(surface) && text !== '--foreground') continue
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
      for (const name of ['--raised', '--picked']) {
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
        pale('info', card), pale('tone-violet', card), pale('tone-violet', rgb(vars, '--picked')),
      ]) if (ratio < 4.5) low.push(`${name}: ${ratio.toFixed(2)}`)
    }
    expect(low).toEqual([])
  })

  it('a label and a chip read in every tone and state (ChipBadgeBlock, ChipBlock)', () => {
    const low: string[] = []
    const tints = new Set<string>()
    for (const vars of grounds) {
      const check = (name: string, text: Rgb, fill: Rgb) => { const r = contrast(text, fill); if (r < 4.5) low.push(`${name}: ${r.toFixed(2)}`) }
      for (const surface of ['--background', '--card', '--sheet', '--paper', '--popover']) {
        const ground = rgb(vars, surface)
        const tint = nightly(surface === '--popover' && dark ? new Map(declared(['.dark .ltm-popover'])) : vars, '--night-tint', NaN)
        for (const [, tone, vivid, strong] of css.matchAll(/\.ltm-tint-([\w-]+) \{ --tint: var\((--[\w-]+)\); --tint-strong: var\((--[\w-]+)\); \}/g)) {
          tints.add(tone)
          const byDay = tone === 'neutral' ? 0.1 : ['info', 'good', 'warning', 'bad'].includes(tone) ? 0.15 : 0.2
          const from = mixOklab(rgb(vars, strong), nightly(vars, '--night-lift', 0), rgb(vars, vivid))
          const fill = over(from, tint || byDay, ground)
          check(`${tone} on ${surface}`, tone === 'neutral' ? over(rgb(vars, '--foreground'), 0.8, fill) : rgb(vars, strong), fill)
        }
        for (const wash of [0, nightly(vars, '--night-over', 0.04), nightly(vars, '--night-press', 0.07)]) check(`chip off on ${surface}`, rgb(vars, '--foreground'), over(rgb(vars, '--foreground'), wash, rgb(vars, '--muted')))
        // Switched off: faint on purpose, but still to be made out, as a disabled button (2.4:1). The last is a picked tab's fill.
        for (const wash of [0, 0.05]) {
          const under = over(rgb(vars, '--foreground'), wash, ground)
          const off = contrast(over(rgb(vars, '--muted-foreground'), 0.7, under), under)
          if (!(off >= 2.4)) low.push(`disabled, ${wash}, on ${surface}: ${off.toFixed(2)}`)
        }
      }
    }
    expect(tints.size).toBe(16)
    expect(low).toEqual([])
  })

  it('a button reads at rest, under the pointer, pressed and disabled (button.tsx, buttons.css)', () => {
    const low: string[] = []
    const share = (vars: Vars, name: string) => parseFloat(vars.get(name)!) / 100
    const black: Rgb = [0, 0, 0]
    const white: Rgb = [1, 1, 1]
    for (const vars of grounds) {
      const check = (name: string, text: Rgb, fill: Rgb) => { const r = contrast(text, fill); if (!(r >= 4.5)) low.push(`${name}: ${r.toFixed(2)}`) }
      const [main, words, remove, control, text] = ['--primary', '--primary-foreground', '--remove', '--control', '--foreground'].map(name => rgb(vars, name))
      const toward = vars.get('--main-toward') === 'black' ? black : words
      check('main', words, over(words, share(vars, '--main-soft'), main))
      check('main, over', words, over(toward, share(vars, '--main-soft') + 0.08, main))
      check('main, pressed', words, over(black, share(vars, '--main-sink'), main))
      for (const sink of [0, 0.09, 0.2]) check(`delete, ${sink}`, white, over(black, sink, remove))
      for (const wash of [0, 0.06]) check(`remove, at rest, over and pressed, ${wash}`, rgb(vars, '--destructive-strong'), over(text, wash, control))
      for (const wash of [0, 0.06, 0.12]) check(`ordinary, ${wash}`, text, over(text, wash, control))
      for (const surface of ['--background', '--card', '--paper']) {
        const ground = rgb(vars, surface)
        // Off is faint on purpose, and still there to be read.
        const off = contrast(over(rgb(vars, '--muted-foreground'), 0.7, ground), ground)
        if (!(off >= 2.4)) low.push(`disabled on ${surface}: ${off.toFixed(2)}`)
      }
    }
    expect(low).toEqual([])
  })

  it('what is on reads in any accent, at rest, under the pointer and pressed (ltm-on)', () => {
    const low: string[] = []
    const share = Number(/color: color-mix\(in srgb, var\(--on\) (\d+)%, hsl\(var\(--foreground\)\)\)/.exec(css)![1]) / 100
    const [up, times, down] = /clamp\(var\(--bar-darkest\) \+ ([\d.]+), l, ([\d.]+) \* var\(--bar-lightest\) - ([\d.]+)\)/.exec(css)!.slice(1).map(Number)
    const fills = [...css.matchAll(/background-color: color-mix\(in srgb, var\(--on\) calc\((\d+)% \+ var\(--more, 0%\)\), transparent\)/g)].map(found => Number(found[1]) / 100)
    expect(fills).toHaveLength(3)
    const fillLightest = Number(/--on: oklch\([^;]*clamp\(var\(--on-darkest, var\(--bar-darkest\)\), l, var\(--on-lightest, ([\d.]+)\)\)/.exec(css)![1])
    const windowPart = windowVars(page, theme, dark)
    const places: Array<[Vars, string[]]> = [
      ...grounds.map((vars): [Vars, string[]] => [vars, ['--background', '--card', '--sheet', '--paper', '--popover']]),
      [tileVars(page, dark), ['--tile']],
      ...(windowPart === page ? [] : [[windowPart, ['--sidebar', '--background']] as [Vars, string[]]]),
    ]
    const accents = { ...MAC_ACCENTS.light, ...Object.fromEntries(Object.entries(MAC_ACCENTS.dark).map(([name, hue]) => [`${name} at night`, hue])), ...OWN_PICKS }
    for (const [vars, surfaces] of places) {
      const [darkest, lightest] = [Number(vars.get('--bar-darkest')) + up, times * Number(vars.get('--bar-lightest')) - down]
      for (const surface of surfaces) for (const [name, hue] of Object.entries(accents)) {
        const picked = [1, 3, 5].map(i => parseInt(hue.slice(i, i + 2), 16) / 255) as Rgb
        const [l, c, h] = toOklch(picked)
        const hold = (low: number, high: number) => Math.max(low, Math.min(high, l))
        const held = fromOklch([hold(nightly(vars, '--on-darkest', Number(vars.get('--bar-darkest'))), nightly(vars, '--on-lightest', fillLightest)), c, h])
        const words = fromOklch([hold(darkest, lightest), c, h])
        // Where the browser cannot hold the lightness, the accent is mixed into the text's colour.
        const plain = over(picked, share, rgb(vars, '--foreground'))
        for (const byDay of fills) {
          const fill = byDay + nightly(vars, '--on-more', 0)
          const ratio = contrast(words, over(held, fill, rgb(vars, surface)))
          if (!(ratio >= 4.5)) low.push(`${name}, ${fill}, on ${surface}: ${ratio.toFixed(2)}`)
          const simple = contrast(plain, over(picked, byDay, rgb(vars, surface)))
          if (!(name in OWN_PICKS) && !(simple >= 4.5)) low.push(`${name}, ${fill}, on ${surface}, plain: ${simple.toFixed(2)}`)
        }
      }
    }
    expect(low).toEqual([])
  })

  it('a table\'s headings read in any accent (ltm-table-head)', () => {
    const low: string[] = []
    const byDay = Number(/--table-head-tint, (\d+)%/.exec(css)![1]) / 100
    const byNight = Number(/\.dark \{ --table-head-tint: (\d+)%/.exec(css)![1]) / 100
    for (const [name, hue] of Object.entries({ ...MAC_ACCENTS.light, ...MAC_ACCENTS.dark, ...OWN_PICKS })) {
      const [l, c, h] = toOklch([1, 3, 5].map(i => parseInt(hue.slice(i, i + 2), 16) / 255) as Rgb)
      const held = fromOklch([Math.max(Number(page.get('--bar-darkest')), Math.min(Number(page.get('--bar-lightest')), l)), c, h])
      const ratio = contrast(rgb(page, '--foreground'), over(held, dark ? byNight : byDay, rgb(page, '--card')))
      if (!(ratio >= 4.5)) low.push(`${name}: ${ratio.toFixed(2)}`)
    }
    expect(low).toEqual([])
  })

  it('the rail, the sidebars and the top bar read, whatever their colour', () => {
    const low: string[] = []
    const vars = windowVars(page, theme, dark)
    const lit = vars !== page
    // Classic's frame is the system's blur under a thin wash: its own colour is the page's.
    for (const surface of ['--sidebar', '--frame', ...(lit ? ['--background', '--card', '--muted', '--accent'] : [])]) {
      const ground = rgb(vars, surface)
      const words = ['--sidebar-foreground', '--sidebar-muted-foreground', ...(lit ? ['--foreground', '--muted-foreground'] : [])]
      const tones = lit && surface === '--sidebar' ? [...vars.keys()].filter(name => /^--(info|tone-\w+|success|warning|destructive)(-strong)?$/.test(name)) : []
      if (lit && surface === '--sidebar') expect(tones.length).toBeGreaterThan(25)
      for (const text of [...words, ...tones]) {
        const ratio = contrast(rgb(vars, text), ground)
        if (ratio < 4.5) low.push(`${text} on ${surface}: ${ratio.toFixed(2)}`)
      }
      if (contrast(rgb(vars, '--ring'), ground) < 3) low.push(`the focus ring on ${surface}`)
    }
    expect(low).toEqual([])
  })

  it('the focus ring is at least 3:1', () => {
    const low: string[] = []
    for (const vars of grounds) {
      for (const [mark, surface] of [
        ['--ring', '--background'], ['--ring', '--card'], ['--ring', '--ground'], ['--ring', '--raised'], ['--ring', '--picked'],
      ]) {
        const ratio = contrast(rgb(vars, mark), rgb(vars, surface))
        if (ratio < 3) low.push(`${mark} on ${surface}: ${ratio.toFixed(2)}`)
      }
    }
    expect(low).toEqual([])
  })

  // By day the raised surface is told by its shadow, a picked item by its line as well; in the dark only the fill does it.
  it('what is selected stands out from what it lies on', () => {
    const low: string[] = []
    for (const vars of grounds) {
      const pairs: Array<[string, string, number]> = dark ? [['--picked', '--card', 1.12], ['--raised', '--background', 1.5]] : []
      for (const [fill, ground, least] of pairs) {
        const ratio = contrast(rgb(vars, fill), rgb(vars, ground))
        if (ratio < least) low.push(`${fill} on ${ground}: ${ratio.toFixed(2)}`)
      }
    }
    expect(low).toEqual([])
  })

  // One rule, by day and at night: a white tile. On a dark ground the fill shows it; on near
  // white its hairline does, at least as much as Moon's (1.2, worked out below).
  it('the selected tile is white, stands out from its ground, and all in it reads', () => {
    const low: string[] = []
    for (const vars of grounds) {
      const inside = tileVars(vars, dark)
      const tile = rgb(vars, '--tile')
      if (luminance(tile) < 0.88) low.push(`the tile is not white: ${luminance(tile).toFixed(2)}`)
      const tones = [...inside.keys()].filter(name => /^--(info|tone-\w+|success|warning|destructive)(-strong)?$/.test(name) && name !== '--tone-lime') // nothing writes in plain lime
      expect(tones.length).toBeGreaterThan(25)
      for (const name of ['--foreground', '--muted-foreground', ...tones]) {
        const ratio = contrast(rgb(inside, name), tile)
        if (ratio < 4.5) low.push(`${name} on the tile: ${ratio.toFixed(2)}`)
      }
      const quiet = contrast(over(rgb(inside, '--foreground'), 0.75, tile), tile)
      if (quiet < 4.5) low.push(`quiet text: ${quiet.toFixed(2)}`)
      const shadow = vars.get('--shadow-picked-row') === 'var(--shadow-picked)' ? vars.get('--shadow-picked')! : vars.get('--shadow-picked-row')!
      const edge = /^0 0 0 0\.5px rgba\((\d+), (\d+), (\d+), ([\d.]+)\)/.exec(shadow)
      const ground = rgb(vars, '--background')
      const shows = edge && !dark
        ? contrast(over([1, 2, 3].map(i => Number(edge[i]) / 255) as Rgb, Number(edge[4]), ground), ground)
        : contrast(tile, ground)
      if (shows < (dark ? 7 : 1.2)) low.push(`tile on its ground: ${shows.toFixed(2)}`)
    }
    expect(low).toEqual([])
  })

  // By day edges and shadows tell a card from the page; at night only the fill can (it was 1.08 in
  // Classic, and Ink's cards were darker than its page, 2026-12-23).
  it('at night each surface is a visible step above the one it lies on', () => {
    if (!dark) return
    const low: string[] = []
    for (const vars of grounds) {
      const steps: Array<[string, string, number]> = [
        ['--card', '--background', 1.15], ['--card', '--ground', 1.15], ['--card', '--sheet', 1.15],
        ['--control', '--card', 1.15], ['--popover', '--paper', 1.3], ['--popover', '--card', 1.3], ['--ink', '--card', 1.3], ['--raised', '--popover', 1.2],
      ]
      for (const [over, under, least] of steps) {
        // Signed: a card darker than its page is not a step up.
        const ratio = (luminance(rgb(vars, over)) + 0.05) / (luminance(rgb(vars, under)) + 0.05)
        if (ratio < least) low.push(`${over} on ${under}: ${ratio.toFixed(2)}`)
      }
      for (const surface of ['--control', '--popover']) {
        const ratio = contrast(rgb(vars, '--muted-foreground'), rgb(vars, surface))
        if (ratio < 4.5) low.push(`quiet words on ${surface}: ${ratio.toFixed(2)}`)
      }
    }
    for (const vars of papers) {
      // What is read stays quieter than a card. A card on it (they are close) and a table's line show by their edge.
      const paper = rgb(vars, '--paper')
      if (luminance(paper) >= luminance(rgb(vars, '--card'))) low.push('paper is not quieter than a card')
      for (const name of ['--control', '--muted']) {
        if (contrast(rgb(vars, name), paper) < 1.15) low.push(`${name} on paper: ${contrast(rgb(vars, name), paper).toFixed(2)}`)
        for (const words of ['--foreground', '--muted-foreground']) if (contrast(rgb(vars, words), rgb(vars, name)) < 4.5) low.push(`${words} on ${name} on paper`)
      }
      const hairline = Number(/0\.5px rgba\(255, 255, 255, ([\d.]+)\)/.exec(vars.get('--shadow-hairline')!)![1])
      for (const [name, line] of [["a card's edge", over([1, 1, 1], hairline, paper)], ["a table's line", over(rgb(vars, '--border'), 0.6, paper)]] as Array<[string, Rgb]>) {
        if (contrast(line, paper) < 1.2) low.push(`${name} on paper: ${contrast(line, paper).toFixed(2)}`)
      }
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
      for (const text of ['--foreground', '--muted-foreground']) {
        const ratio = contrast(rgb(vars, text), menu)
        if (ratio < 4.5) low.push(`${text} in a menu: ${ratio.toFixed(2)}`)
      }
      if (contrast(rgb(vars, '--raised'), menu) < 1.2) low.push('a hovered row in a menu')
    }
    expect(low).toEqual([])
  })

  it('a row under the pointer or the keyboard reads in a menu, a red one too', () => {
    const low: string[] = []
    for (const vars of grounds) {
      const row = rgb(vars, dark ? '--raised' : '--muted')
      for (const [name, ratio] of [
        ['text', contrast(rgb(vars, '--foreground'), row)],
        ['quiet text', contrast(over(rgb(vars, '--foreground'), 0.75, row), row)],
        ['red', contrast(rgb(new Map(dark ? declared(['.dark .ltm-popover']) : vars), '--destructive'), row)],
      ] as Array<[string, number]>) if (ratio < 4.5) low.push(`${name}: ${ratio.toFixed(2)}`)
    }
    expect(low).toEqual([])
  })

  it('a number in the explorer reads on its pale disc', () => {
    const low: string[] = []
    for (const vars of grounds) {
      for (const surface of ['--background', ...(theme === 'classic' ? [] : ['--panel', '--panel-sunken'])]) {
        const disc = over(rgb(vars, '--foreground'), 0.1, rgb(vars, surface))
        const ratio = contrast(over(rgb(vars, '--foreground'), 0.8, disc), disc)
        if (ratio < 4.5) low.push(`number on ${surface}: ${ratio.toFixed(2)}`)
      }
    }
    expect(low).toEqual([])
  })

  it('the ring and the line of a picked item show in any accent, and the words on it read', () => {
    const low: string[] = []
    const accents = [...Object.values(MAC_ACCENTS.light), ...Object.values(MAC_ACCENTS.dark), ...Object.values(OWN_PICKS)]
    expect(css).toMatch(/\.ltm-picked \{ --picked-line: var\(--accent-line\); \}/)
    const margin = Number(/--bar-darkest\) \+ ([\d.]+)/.exec(css.slice(css.indexOf('--accent-line: oklch')))![1])
    const lines = (vars: Vars) => {
      const [darkest, lightest] = [Number(vars.get('--bar-darkest')) + margin, Number(vars.get('--bar-lightest')) - margin]
      return accents.map((hue): [string, Rgb] => {
        const [l, c, h] = toOklch([1, 3, 5].map(i => parseInt(hue.slice(i, i + 2), 16) / 255) as Rgb)
        return [hue, fromOklch([Math.min(lightest, Math.max(darkest, l)), c, h])]
      })
    }
    const check = (name: string, ratio: number, least: number) => { if (!(ratio >= least)) low.push(`${name}: ${ratio.toFixed(2)}`) }
    const window = windowVars(page, theme, dark)
    for (const surface of ['--sidebar', '--frame']) for (const [hue, line] of lines(window)) check(`ring ${hue} on ${surface}`, contrast(line, rgb(window, surface)), 3)
    for (const vars of grounds) {
      check('small words on a picked item', contrast(rgb(vars, '--muted-foreground'), rgb(vars, '--picked')), 4.5)
      for (const [hue, line] of lines(vars)) {
        for (const surface of ['--background', '--card', '--ground', '--paper', '--raised', '--picked']) check(`ring ${hue} on ${surface}`, contrast(line, rgb(vars, surface)), 3)
      }
    }
    expect(low).toEqual([])
  })

  // The other two styles (themes/selection.css): grey with light words at night, and the selection colour.
  it('the quiet and the coloured selection show, and all in them reads in any accent', () => {
    const low: string[] = []
    // `declared` cuts a rule's names at each comma, so `:is(.ltm-tile, .ltm-picked)` is asked for by its first half.
    const strong = declared([":root[data-selection='colour'] :is(.ltm-tile"]).filter(([name]) => name.startsWith('--'))
    expect(strong.length).toBeGreaterThan(13)
    const [, L, most] = /0?([\d.]+) min\(c, ([\d.]+)\)/.exec(page.get('--selected-colour')!)!.map(Number)
    const muted = declared([dark ? ":root[data-selection='colour'].dark .ltm-picked" : ":root[data-selection='colour']:not(.dark) :is(.ltm-tile"])
    expect(muted.map(([name]) => name)).toEqual(['--muted-foreground', '--destructive'])
    const fills = Object.entries({ ...MAC_ACCENTS[dark ? 'dark' : 'light'], ...OWN_PICKS }).map(([name, hue]): [string, Rgb] => {
      const [, c, h] = toOklch([1, 3, 5].map(i => parseInt(hue.slice(i, i + 2), 16) / 255) as Rgb)
      return [name, fromOklch([L, Math.min(c, most), h])]
    })
    for (const vars of grounds) {
      const inside = new Map([...vars, ...strong, ...muted])
      for (const [fill, colour] of [...fills, ...(dark ? [['grey', rgb(vars, '--raised')] as [string, Rgb]] : [])]) {
        for (const name of ['--foreground', '--muted-foreground', '--destructive', ...strong.map(([tone]) => tone)]) {
          const ratio = contrast(rgb(inside, name), colour)
          if (ratio < 4.5) low.push(`${name} on ${fill}: ${ratio.toFixed(2)}`)
        }
        const shows = contrast(colour, rgb(vars, '--background'))
        if (dark && shows < 1.4) low.push(`${fill} on its ground: ${shows.toFixed(2)}`)
      }
    }
    expect(low).toEqual([])
  })

  it('the flat selection shows by day on its ground, and all in it reads', () => {
    if (dark) return
    const share = (value: string) => Number(/ (\d+)%/.exec(value)![1]) / 100
    const low: string[] = []
    const isDarkWindow = DARK_WINDOW_THEMES_BLOCK.has(theme as UIThemeId)
    const mix = share(isDarkWindow ? declared([":root[data-ltm-window='dark']"]).find(([name]) => name === '--selected-flat')![1] : declared([':root']).find(([name]) => name === '--selected-flat')![1])
    const over = rgb(page, isDarkWindow ? '--tile' : '--tile-foreground')
    // The window's top strip takes its grey from the wallpaper: a light one and a darker one stand for it.
    const strips: Rgb[] = isDarkWindow ? [] : [[0.94, 0.94, 0.95], [0.86, 0.86, 0.86], [0.8, 0.8, 0.8]]
    const inside = new Map([...page, ...declared([":root[data-selection='flat'] .ltm-tile", ":root[data-selection='flat']:not(.dark) .ltm-tile"]).filter(([name]) => !name.startsWith('--shadow'))])
    for (const [at, under] of [rgb(page, '--sidebar'), ...strips].entries()) {
      const fill = over.map((part, i) => part * mix + under[i] * (1 - mix)) as Rgb
      // A tab in the strip holds its name alone.
      for (const name of at ? ['--tile-foreground'] : ['--tile-foreground', '--muted-foreground', '--destructive', '--success', '--warning', '--info', '--tone-orange', '--tone-teal', '--tone-lime']) {
        const ratio = contrast(rgb(inside, name), fill)
        if (ratio < 4.5) low.push(`${name} on ground ${at}: ${ratio.toFixed(2)}`)
      }
      const shows = contrast(fill, under)
      if (shows < 1.12) low.push(`on ground ${at}: ${shows.toFixed(2)}`)
    }
    expect(low).toEqual([])
  })

  it("the open file's number and icon read in any accent, and keep its colour", () => {
    const low: string[] = []
    const tile = rgb(page, '--tile')
    const bump = (name: string, h: number, c: number) => {
      const [, at, power] = /cos\(\(h - (\d+)\) \* 1deg\)\), (\d+)\)/.exec(page.get(`--accent-${name}`)!)!
      return Math.min(1, c * 12) * Math.max(0, Math.cos((h - Number(at)) * Math.PI / 180)) ** Number(power)
    }
    const made = (token: string, [l, c, h]: [number, number, number]) => {
      const rule = /min\(l, ([\d.]+) \+ ([\d.]+) \* var\(--accent-yellow\) \+ ([\d.]+) \* var\(--accent-orange\) - ([\d.]+) \* var\(--accent-green\)\) c calc\(h - (\d+) \*/.exec(page.get(token)!)!
      const [base, yellow, orange, green, turn] = rule.slice(1).map(Number)
      const o = bump('orange', h, c)
      return fromOklch([Math.min(l, base + yellow * bump('yellow', h, c) + orange * o - green * bump('green', h, c)), c, h - turn * o])
    }
    const equal = Number(/clamp\(0, \(([\d.]+) -/.exec(page.get('--selected-accent-white')!)![1])
    const doneShares = ['over', 'press'].map((state): [string, number] => [state, Number(/away\) (\d+)%/.exec(page.get(`--done-${state}`)!)![1]) / 100])
    for (const [name, hue] of Object.entries({ ...MAC_ACCENTS[dark ? 'dark' : 'light'], ...OWN_PICKS })) {
      const picked = toOklch([1, 3, 5].map(i => parseInt(hue.slice(i, i + 2), 16) / 255) as Rgb)
      const disc = made('--selected-accent-solid', picked)
      const white = luminance(disc) < equal
      const onDisc = contrast(white ? [1, 1, 1] : [0, 0, 0], disc)
      const icon = contrast(made('--selected-accent-icon', picked), tile)
      if (onDisc < 4.5) low.push(`number on ${name}: ${onDisc.toFixed(2)}`)
      // Done (button.tsx): the same words on it, also under the pointer and pressed (buttons.css).
      for (const [state, share] of doneShares) {
        const onDone = contrast(white ? [1, 1, 1] : [0, 0, 0], over(white ? [0, 0, 0] : [1, 1, 1], share, disc))
        if (onDone < 4.5) low.push(`Done in ${name}, ${state}: ${onDone.toFixed(2)}`)
      }
      if (icon < 3) low.push(`icon in ${name}: ${icon.toFixed(2)}`)
      if (white === name.includes('yellow')) low.push(`${name} has the wrong digit`)
      // Clear, not muddy: as strong as the accent itself, and no darker than the digit asks for.
      const [l, c] = toOklch(disc)
      if (c < picked[1] * 0.9) low.push(`${name} is dull: ${c.toFixed(3)} of ${picked[1].toFixed(3)}`)
      if (l < Math.min(picked[0], 0.535) - 0.01) low.push(`${name} is too dark: ${l.toFixed(2)}`)
    }
    expect(low).toEqual([])
  })

  it('a progress bar shows on its track in any accent, done and stopped too', () => {
    const low: string[] = []
    const accents = [...Object.values(MAC_ACCENTS.light), ...Object.values(MAC_ACCENTS.dark), ...Object.values(OWN_PICKS)]
    for (const vars of [...grounds, windowVars(page, theme, dark), tileVars(page, dark)]) {
      const fills: Array<[string, Rgb]> = [
        ...accents.map((hue): [string, Rgb] => [hue, [1, 3, 5].map(i => parseInt(hue.slice(i, i + 2), 16) / 255) as Rgb]),
        ...['--success-vivid', '--warning-vivid', '--destructive-vivid'].map((name): [string, Rgb] => [name, rgb(vars, name)]),
      ]
      const [darkest, lightest] = [Number(vars.get('--bar-darkest')), Number(vars.get('--bar-lightest'))]
      // On a selected tile the ground is the tile.
      for (const surface of vars.get('--foreground') === 'var(--tile-foreground)' ? ['--tile'] : ['--background', '--card']) {
        const track = over(rgb(vars, '--foreground'), 0.1, rgb(vars, surface))
        for (const [name, colour] of fills) {
          const [l, c, h] = toOklch(colour)
          const ratio = contrast(fromOklch([Math.min(lightest, Math.max(darkest, l)), c, h]), track)
          if (!(ratio >= 3)) low.push(`${name} on ${surface}: ${ratio.toFixed(2)}`)
        }
      }
    }
    expect(low).toEqual([])
  })

  // Yellow, mint and pale blue names on light grey could not be read (2026-12-24).
  it("a project's name reads in every colour of the palette", () => {
    const low: string[] = []
    const shownAs = (vars: Vars, stroke: string, isNight: boolean): Rgb[] => {
      const [shade, end, bound, when] = isNight ? ['dark', 'white', 'max', 'night'] : ['light', 'black', 'min', 'day']
      const [, share] = new RegExp(`--project-${shade}\\) (\\d+)%, ${end}`).exec(css)!
      expect(css).toContain(`oklch(from var(--project-${shade}) ${bound}(l, var(--project-name-${when})) c h)`)
      const limit = vars.get(`--project-name-${when}`)
      const own = stroke.match(/\d+/g)!.map(part => Number(part) / 255) as Rgb
      return [...relit(own, l => (isNight ? Math.max(l, Number(limit)) : Math.min(l, Number(limit)))), over(own, Number(share) / 100, isNight ? [1, 1, 1] : [0, 0, 0])]
    }
    const names = Array.from({ length: 60 }, (_, at) => `project-${at}`)
    setCachedProjectKeysBlock(names)
    const check = (vars: Vars, isNight: boolean, surfaces: string[]) => {
      for (const name of [...names, '[noise]', '<unknown>']) {
        const { stroke } = getProjectColor(name, isNight)
        const words = shownAs(vars, stroke, isNight)
        for (const surface of surfaces) {
          const ground = rgb(vars, surface)
          // On the plain surface, and on a wash of its own colour as a picked chip on a page has it
          const wash = over(stroke.match(/\d+/g)!.map(part => Number(part) / 255) as Rgb, 0.15, ground)
          for (const under of surface === '--popover' ? [ground] : [ground, wash]) {
            const ratio = Math.min(...words.map(colour => contrast(colour, under)))
            if (ratio < 4.5) low.push(`${stroke} on ${surface}: ${ratio.toFixed(2)}`)
          }
        }
      }
    }
    check(page, dark, ['--background', '--card', '--ground', '--paper', '--popover'])
    check(windowVars(page, theme, dark), dark || DARK_WINDOW_THEMES_BLOCK.has(theme as UIThemeId), ['--sidebar']) // no name stands on the frame
    setCachedProjectKeysBlock([])
    expect(low).toEqual([])
  })

  it('the open file reads where the browser cannot make that colour', () => {
    const low: string[] = []
    const plain = declared([':root']).filter(([name]) => name.startsWith('--selected-accent')).slice(0, 3)
    expect(plain.map(([, value]) => value.startsWith('color-mix') || value.startsWith('hsl'))).toEqual([true, true, true])
    for (const [name, hue] of Object.entries(MAC_ACCENTS[dark ? 'dark' : 'light'])) {
      const picked = [1, 3, 5].map(i => parseInt(hue.slice(i, i + 2), 16) / 255) as Rgb
      const digit = contrast([0.09, 0.09, 0.09], over(picked, 0.2, [1, 1, 1]))
      const icon = contrast(over(picked, 0.75, [0, 0, 0]), rgb(page, '--tile'))
      if (digit < 4.5) low.push(`number on ${name}: ${digit.toFixed(2)}`)
      if (icon < 3) low.push(`icon in ${name}: ${icon.toFixed(2)}`)
    }
    expect(low).toEqual([])
  })
})
