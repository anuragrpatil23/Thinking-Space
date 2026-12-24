import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { appCss } from './appCss'

// What a phone needs from the shared styles, each lost once without anyone seeing it on a Mac.
const read = (file: string) => readFileSync(resolve(__dirname, '../src', file), 'utf8')
const css = appCss()
const touch = read('themes/touch.css')

describe('small screens', () => {
  it('a full-screen sheet ends above the keyboard', () => {
    const sheet = touch.slice(touch.indexOf("html[data-ltm-ios-phone='true'] [data-ltm-sheet] {"))
    expect(sheet.slice(0, sheet.indexOf('}'))).toMatch(/padding-bottom: max\([^;]*--ltm-keyboard-inset/)
  })

  it('the strip under the clock is a default a page can drop: its :has() adds no weight', () => {
    expect(css).not.toMatch(/\.ltm-app-main:not\(:has\(/)
  })

  it('a page is no taller than its room, so the main area does not scroll under it', () => {
    expect(css.lastIndexOf('min-height: 100%;')).toBeGreaterThan(css.indexOf('min-height: calc(100dvh - 3.5rem)'))
  })

  it('a control with a small look takes a touch 44 points tall', () => {
    const reach = touch.slice(touch.indexOf('.ltm-touch-reach:not(:disabled)::after {'))
    expect(reach.slice(0, reach.indexOf('}'))).toContain('height: max(100%, 2.75rem)')
  })
})
