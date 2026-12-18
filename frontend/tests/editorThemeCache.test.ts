import { describe, expect, it } from 'vitest'

import {
  cachedEditorThemeBlock,
  cachedEditorThemeCountBlock,
} from '@/components/lego_blocks/units/editorThemeCacheBlock'

describe('cachedEditorThemeBlock', () => {
  it('hands back the same theme for the same look, so opening a note adds no style rules', () => {
    // Before: each editor made its own theme, and a 30-minute soak gained
    // 62,000 style rules that the page never drops.
    const before = cachedEditorThemeBlock({ '.cm-cursor': { borderLeftWidth: '2.5px' } })
    const count = cachedEditorThemeCountBlock()
    const again = cachedEditorThemeBlock({ '.cm-cursor': { borderLeftWidth: '2.5px' } })
    expect(again).toBe(before)
    expect(cachedEditorThemeCountBlock()).toBe(count)
  })

  it('a different look, or the dark flag, is a theme of its own', () => {
    const light = cachedEditorThemeBlock({ '&': { fontSize: '13px' } })
    expect(cachedEditorThemeBlock({ '&': { fontSize: '15px' } })).not.toBe(light)
    expect(cachedEditorThemeBlock({ '&': { fontSize: '13px' } }, { dark: true })).not.toBe(light)
  })
})
