// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { UIThemeProviderBlock, useUIThemeBlock } from '@/components/lego_blocks/units/UIThemeBlock'
import { UI_THEME_OPTIONS_BLOCK } from '@/services/lego_blocks/units/uiThemeBlock'

// The editor, drawings, web pages and code views cannot read the theme's CSS: they ask resolvedColorMode.
// In Ink with the Light appearance it said "light" on a dark page, and a note being edited was white
// with nearly white words (2026-12-23).

let look: ReturnType<typeof useUIThemeBlock>
function Reader() {
  look = useUIThemeBlock()
  return null
}
const pageIsDark = () => document.documentElement.classList.contains('dark')

afterEach(cleanup)

describe('resolvedColorMode', () => {
  it('says what the page is drawn in, in every theme and mode', () => {
    render(<UIThemeProviderBlock><Reader /></UIThemeProviderBlock>)
    for (const { id } of UI_THEME_OPTIONS_BLOCK) {
      for (const mode of ['light', 'dark'] as const) {
        act(() => { look.setThemeId(id); look.setColorModeId(mode) })
        expect(look.resolvedColorMode, `${id}, ${mode}`).toBe(id === 'ink' ? 'dark' : mode)
        expect(pageIsDark(), `${id}, ${mode}: the page`).toBe(look.resolvedColorMode === 'dark')
      }
    }
  })

  it('keeps the person\'s own choice, which comes back when they leave Ink', () => {
    render(<UIThemeProviderBlock><Reader /></UIThemeProviderBlock>)
    act(() => { look.setColorModeId('light'); look.setThemeId('ink') })
    expect(look.colorModeId).toBe('light')
    act(() => look.setThemeId('classic'))
    expect(look.resolvedColorMode).toBe('light')
    expect(pageIsDark()).toBe(false)
  })
})
