// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { beforeAll, beforeEach, expect, it } from 'vitest'
import postcss from 'postcss'
import tailwindcss from 'tailwindcss'
// @ts-expect-error plain JS, read by Tailwind itself
import config from '../tailwind.config.js'
import { installKeyboardNavBlock } from '../src/services/lego_blocks/units/keyboardNavBlock'

const shown = () => document.documentElement.hasAttribute('data-keyboard-nav')
const press = (key: string, init: KeyboardEventInit = {}) => window.dispatchEvent(new KeyboardEvent('keydown', { key, ...init }))

beforeAll(installKeyboardNavBlock)
beforeEach(() => { window.dispatchEvent(new Event('pointerdown')) })

it('does not take a screenshot shortcut for keyboard navigation', () => {
  press('Shift')
  press('Meta', { shiftKey: true })
  press('4', { metaKey: true, shiftKey: true })
  press('ArrowLeft', { metaKey: true })
  expect(shown()).toBe(false)
})

it('is not turned on by arrow keys: the caret in a note, the highlight in a menu opened with a click', () => {
  for (const key of ['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageDown', 'Escape', 'Enter']) press(key)
  expect(shown()).toBe(false)
})

it('starts with a key that moves the focus and ends with a click', () => {
  press('Tab')
  expect(shown()).toBe(true)
  window.dispatchEvent(new Event('pointerdown'))
  press('F6')
  expect(shown()).toBe(true)
  window.dispatchEvent(new Event('pointerdown'))
  expect(shown()).toBe(false)
})

it('is what every focus-visible class waits for, text fields aside', async () => {
  const content = [{ raw: '<a class="focus-visible:ring-2 group-focus-visible:ring-2">' }]
  const { css } = await postcss([tailwindcss({ ...config, content })]).process('@tailwind utilities', { from: undefined })
  const selectors = css.match(/[^{}]*:focus-visible[^{}]*(?=\{)/g) ?? []
  expect(selectors.length).toBeGreaterThanOrEqual(2)
  const always = selectors.filter((selector) => !selector.includes('data-keyboard-nav'))
  expect(always).toHaveLength(1)
  expect(always[0]).toContain(':where(input, textarea, select, [contenteditable])')
})

it('hides a ring with a clear outline, which cannot fade out where focus has just been', () => {
  const rule = readFileSync('src/themes/focus.css', 'utf8').match(/:root:not\(\[data-keyboard-nav\]\)[^{]*\{([^}]*)\}/)?.[1]
  expect(rule).toContain('outline: 2px solid transparent')
})
