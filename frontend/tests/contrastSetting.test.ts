import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

// "Increase contrast" of the iPhone and iPad (themes/contrast.css): quiet text 7:1 and an edge 3:1 on
// every surface a theme has, and nothing of it without the attribute the shell writes.

const read = (name: string) => readFileSync(resolve(__dirname, '../src/themes', name), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
const contrastCss = read('contrast.css')

const rulesOf = (css: string) => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({ selector: selector.trim(), body }))
const light = (value: string): number => {
  const [h, s, l] = value.split(' ').map(parseFloat)
  const [S, L] = [s / 100, l / 100]
  const f = (n: number) => { const k = (n + h / 30) % 12; return L - S * Math.min(L, 1 - L) * Math.max(-1, Math.min(k - 3, 9 - k, 1)) }
  const [r, g, b] = [f(0), f(8), f(4)].map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const ratio = (a: string, b: string) => { const [hi, lo] = [light(a), light(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05) }

const [day, night] = rulesOf(contrastCss).filter(rule => rule.body.includes('--muted-foreground:'))
  .map(rule => (name: string) => new RegExp(`${name}: ([\\d. %]+);`).exec(rule.body)![1])

describe('Increase contrast', () => {
  it.each(['classic', 'kraft', 'ink', 'moon'])('reads and shows its edges on every surface of %s', (theme) => {
    const low: string[] = []
    for (const { body } of rulesOf(read(`named/${theme}.css`))) {
      const surfaces = [...body.matchAll(/(--(?:background|sidebar|sheet|paper|card|band|panel|panel-sunken|muted|popover|control|frame)): ([\d.]+ [\d.]+% [\d.]+%);/g)]
      for (const [, name, value] of surfaces) {
        const say = light(value) > 0.4 ? day : night
        if (ratio(say('--muted-foreground'), value) < 7) low.push(`text on ${name} ${value}: ${ratio(say('--muted-foreground'), value).toFixed(1)}`)
        if (ratio(say('--border'), value) < 3) low.push(`edge on ${name} ${value}: ${ratio(say('--border'), value).toFixed(1)}`)
      }
    }
    expect(low).toEqual([])
  })

  it('holds only where the shell says that the setting is on', () => {
    const loose = rulesOf(contrastCss).flatMap(rule => rule.selector.split(/,\s*\n/)).filter(one => !/^html\[data-ltm-(contrast='more'|solid)\]/.test(one.trim()))
    expect(loose).toEqual([])
  })

  it('is written by the shell under the names the style asks for', () => {
    const shell = readFileSync(resolve(__dirname, '../ios/App/App/AppDelegate.swift'), 'utf8')
    expect(shell).toContain('("ltmContrast", "more"')
    expect(shell).toContain('("ltmSolid", "true"')
  })
})
