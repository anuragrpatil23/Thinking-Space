// One CM6 theme per distinct look, made once and handed back after.
//
// `EditorView.theme()` makes a style module with its own generated class, and
// mounting it adds that module's rules to the page for good: style-mod never
// takes rules out, and its own docs say to make modules once and reuse them.
// The editors here built their theme inside a component, so every note opened
// for editing added another copy of the same rules: 62,000 style rules (about
// 15 MB) in a 30-minute run of `npm run look -- soak`. A theme is plain data,
// so the spec itself is the key: the same look returns the same extension, and
// the page holds one set of rules per look actually used.

import { EditorView } from '@codemirror/view'
import type { Extension } from '@codemirror/state'

type ThemeSpecBlock = Parameters<typeof EditorView.theme>[0]
type ThemeOptionsBlock = Parameters<typeof EditorView.theme>[1]

const THEMES_BLOCK = new Map<string, Extension>()

export function cachedEditorThemeBlock(spec: ThemeSpecBlock, options?: ThemeOptionsBlock): Extension {
  const key = JSON.stringify([spec, options ?? null])
  let theme = THEMES_BLOCK.get(key)
  if (!theme) {
    theme = EditorView.theme(spec, options)
    THEMES_BLOCK.set(key, theme)
  }
  return theme
}

/** How many distinct themes have been made, for the test. */
export function cachedEditorThemeCountBlock(): number {
  return THEMES_BLOCK.size
}
