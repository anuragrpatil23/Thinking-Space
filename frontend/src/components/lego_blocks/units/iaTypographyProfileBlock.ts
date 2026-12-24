import type { Extension } from '@codemirror/state'
import { EDITOR_GLIDE_CARET_THEME_SPEC_BLOCK } from './editorCaretThemeBlock'

// Focus typography profile — the iA-Writer-style writing surface used by the
// New Note tab. Deliberately a *per-instance profile*, not a global setting:
// the explorer editor keeps reading `markdownEditorSettingsBlock` and must not
// shift when this changes. (Editor contract: "per-profile decoration routing".)
//
// Font note: iA's own Mono/Duo/Quattro files ship with no LICENSE and a README
// that forbids themes imitating their products, so we do NOT bundle them. IBM
// Plex Mono is what those faces were modified *from* and is OFL-1.1, so it is
// both the legitimate and the closest-available choice.
//
// These CSS imports must stay in this module (or another module only reachable
// from `MarkdownRichEditorBlock`) so Vite keeps the @font-face rules inside the
// lazy editor chunk. Importing them from `index.css` would put a webfont on the
// startup path — see docs/contracts/STARTUP-PERFORMANCE.md.
import '@fontsource/ibm-plex-mono/400.css'
import '@fontsource/ibm-plex-mono/400-italic.css'
import '@fontsource/ibm-plex-mono/600.css'
import '@fontsource/ibm-plex-mono/600-italic.css'
import { DOCUMENT_FONT_STACKS_BLOCK, readMarkdownEditorSettingsBlock } from '@/services/lego_blocks/integrations/markdownEditorSettingsBlock'
import { cachedEditorThemeBlock } from './editorThemeCacheBlock'

export type EditorTypographyProfileBlock = 'default' | 'focus'

export const FOCUS_FONT_STACK_BLOCK =
  '"IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace'

/** Measure cap. 66ch is the classic prose measure, but it was cut for a
 *  *proportional* face — in a monospace every character is as wide as an `m`,
 *  so the same count renders a visibly narrower column with a lot of dead
 *  margin either side. Widened to 76ch (2026-07-31) to put the rendered width
 *  back where the classic measure actually sits. */
const FOCUS_MEASURE_BLOCK = '76ch'

/** Bottom padding reserved for the on-screen keyboard, read from a CSS variable
 *  rather than baked into the theme. The inset changes several times while iOS
 *  animates the keyboard in, and a themed value would mean a CM6
 *  `StateEffect.reconfigure` — plus a freshly compiled StyleModule and another
 *  `<style>` element — on every one of those frames. That was the stall on the
 *  first tap into the New Note surface (2026-08-01). The host publishes this
 *  var on the editor root instead, so the keyboard only ever moves padding. */
export const FOCUS_KEYBOARD_INSET_VAR_BLOCK = '--ltm-focus-keyboard-inset'

export interface FocusTypographyOptionsBlock {
  /** Phone/compact surfaces drop the measure cap and shrink the padding —
   *  a 66ch column inside a 390px viewport reads as a narrow ribbon. */
  compact?: boolean
  /** The face, size and leading a note is read in, as Settings has them. */
  readingFace?: boolean
}

/** CM6 theme for the focus profile. Pairs with the `'dim'` marker mode in
 *  `markdownSyntaxHidingExtensionBlock` — together they are the iA look. */
export function createFocusTypographyThemeBlock(
  options: FocusTypographyOptionsBlock = {},
): Extension {
  const compact = options.compact ?? false
  const reading = options.readingFace ? readMarkdownEditorSettingsBlock() : null
  const keyboardInset = `var(${FOCUS_KEYBOARD_INSET_VAR_BLOCK}, 0px)`

  return cachedEditorThemeBlock({
    '.cm-scroller': {
      fontFamily: reading ? DOCUMENT_FONT_STACKS_BLOCK[reading.documentFontFamily] : FOCUS_FONT_STACK_BLOCK,
      // Both follow the system's text size on iOS; without the variables they are 1.
      fontSize: reading ? `calc(${reading.documentFontSizePx}px * var(--grow-read, 1))` : compact ? '16px' : '17px',
      lineHeight: reading ? 'calc(1.3 + 0.45 * var(--grow-ease, 1))' : '1.8',
      // Plex Mono's default figures are fine, but disabling ligatures keeps
      // `->` and `!=` from fusing mid-sentence in prose.
      fontVariantLigatures: 'none',
    },
    '.cm-content': {
      // `min(…, 100%)`, never the bare measure: a 76ch monospace column is
      // ~770px, so on a 390px phone the bare cap plus `margin-inline: auto`
      // pushed half the column off the left edge of the screen and the first
      // characters of every line were unreachable (2026-08-01). The compact
      // flag still drops the cap outright; this is the guard for when a caller
      // forgets to set it.
      maxWidth: compact ? '100%' : `min(${reading ? '66ch' : FOCUS_MEASURE_BLOCK}, 100%)`,
      marginInline: 'auto',
      padding: compact
        ? `2rem 1.25rem calc(1.5rem + ${keyboardInset})`
        : `4rem 0 calc(8rem + ${keyboardInset})`,
    },
    // The caret every writing surface shares — see editorCaretThemeBlock.
    ...EDITOR_GLIDE_CARET_THEME_SPEC_BLOCK,
    '.cm-line': {
      padding: '0',
    },
  })
}
