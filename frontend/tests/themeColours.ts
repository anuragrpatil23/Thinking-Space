import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

// Reading a theme's file and working out contrast, for the checks that need every theme's page.

export type Rgb = [number, number, number]

export const LOOKS: Array<{ theme: string; dark: boolean }> = [
  { theme: 'classic', dark: false }, { theme: 'classic', dark: true }, { theme: 'kraft', dark: false }, { theme: 'kraft', dark: true },
  { theme: 'moon', dark: false }, { theme: 'moon', dark: true }, { theme: 'ink', dark: true },
]

/** An `H S% L%` value as red, green and blue, 0 to 1. */
export function fromHsl(value: string): Rgb {
  const [h, s, l] = value.split(' ').map(part => parseFloat(part))
  const f = (n: number) => {
    const k = (n + h / 30) % 12
    return l / 100 - (s / 100) * Math.min(l / 100, 1 - l / 100) * Math.max(-1, Math.min(k - 3, 9 - k, 1))
  }
  return [f(0), f(8), f(4)]
}

/** Every value a theme gives a surface of the page in one mode: once each, but for Ink's page inside
 *  the shell. The parts on the window (rail, sidebars, top bar) are not the page. */
export function themeSurfaces(theme: string, dark: boolean, name: string): Rgb[] {
  const css = readFileSync(resolve(__dirname, `../src/themes/named/${theme}.css`), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
  const own = `[data-ltm-theme='${theme}']`
  const inLook = (selector: string) => (theme === 'ink' ? true : dark ? selector.includes('.dark[') : selector.includes(`${own}:not(.dark)`))
  return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter(rule => inLook(rule[1]) && !rule[1].includes('.ltm-window-part'))
    .flatMap(rule => [...rule[2].matchAll(new RegExp(`--${name}: ([^;]+);`, 'g'))].map(match => fromHsl(match[1])))
}

export function luminance(colour: Rgb): number {
  const [r, g, b] = colour.map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function contrast(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

/** A `rgb()`, `rgba()` or `#rrggbb` colour as it shows over `under`. */
export function shown(colour: string, under: Rgb): Rgb {
  const hex = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(colour)
  const parts = hex ? [1, 2, 3].map(i => parseInt(hex[i], 16)) : [...colour.matchAll(/[\d.]+/g)].map(Number)
  const alpha = parts[3] ?? 1
  return [0, 1, 2].map(i => (parts[i] / 255) * alpha + under[i] * (1 - alpha)) as Rgb
}
