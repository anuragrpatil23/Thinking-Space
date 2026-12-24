// How the note editor looks: its type, measure, caret, gutters and selection.
// Prose looks like the page it becomes; code keeps the look of an editor.

import {
  EDITOR_NATIVE_CARET_COLOR_BLOCK,
  EDITOR_SELECTION_THEME_SPEC_BLOCK,
} from '@/components/lego_blocks/units/editorCaretThemeBlock'
import { cachedEditorThemeBlock } from '@/components/lego_blocks/units/editorThemeCacheBlock'
import { inlineDiffThemeSpecBlock } from '@/components/lego_blocks/units/inlineDiffWidgetBlock'
import { DOCUMENT_FONT_STACKS_BLOCK, readMarkdownEditorSettingsBlock } from '@/services/lego_blocks/integrations/markdownEditorSettingsBlock'

export function richEditorThemeBlock({ compactMobile, focusProfile, isIphoneRuntime, proseEditing }: {
  compactMobile: boolean
  /** The writing surface has type and caret of its own (`iaTypographyProfileBlock`). */
  focusProfile: boolean
  isIphoneRuntime: boolean
  /** Markdown shown as it reads, not as code. */
  proseEditing: boolean
}) {
  return cachedEditorThemeBlock({
    '&': {
      display: 'flex',
      flexDirection: 'column',
      flex: '1 1 auto',
      height: '100%',
      minHeight: '100%',
      backgroundColor: 'transparent',
      maxWidth: '100%',
      overflow: 'hidden',
      color: 'hsl(var(--foreground))',
      // Typography and caret are ceded to the focus profile when it owns this
      // instance. Two `EditorView.theme()`s setting the same property is a
      // cascade race decided by StyleModule *mount* order, not by which
      // extension came last in the array — so "layer focusTheme afterwards"
      // did not actually make it win (2026-07-31). Not setting the property
      // twice is what makes it deterministic.
      caretColor: focusProfile
        ? 'var(--ltm-explorer-selected-color, hsl(var(--primary)))'
        : (proseEditing ? 'hsl(var(--primary))' : 'hsl(var(--foreground))'),
    },
    '.cm-scroller': {
      height: '100%',
      minHeight: '100%',
      overflowY: 'auto',
      overflowX: 'hidden',
      backgroundColor: 'transparent',
      // Font stack/size/leading: focus profile's when active — see above.
      ...(focusProfile ? {} : {
        fontFamily: proseEditing
          ? DOCUMENT_FONT_STACKS_BLOCK[readMarkdownEditorSettingsBlock().documentFontFamily]
          : 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
        fontSize: proseEditing ? `calc(${readMarkdownEditorSettingsBlock().documentFontSizePx}px * var(--grow-read, 1))` : '13px',
        lineHeight: proseEditing ? 'calc(1.3 + 0.45 * var(--grow-ease, 1))' : '1.5',
      }),
    },
    '.cm-line': {
      overflowWrap: 'anywhere',
      wordBreak: 'break-word',
    },
    // View mode collapses blank markdown lines into paragraph spacing; give
    // empty editor lines a compressed height so the rhythm matches instead
    // of every blank line costing a full text row.
    ...(proseEditing
      ? {
          '.cm-line:has(> br:only-child)': {
            lineHeight: '0.7',
            minHeight: '0.7em',
          },
        }
      : {}),
    '.cm-content': {
      minHeight: '100%',
      // The page's words, as read; here because the dark theme's own grey wins on the editor itself.
      ...(proseEditing ? { color: 'hsl(var(--foreground) / 0.9)' } : {}),
      // iPhone runs without `drawSelection` so iOS can own the selection, and
      // the tuned `.cm-cursor` goes with it — that caret is a div CM6 draws.
      // The native caret takes the same colour here; its width and blink are
      // UIKit's, and the glide is not recoverable this way (2026-08-01).
      // Gated on the same flag as `drawSelection`, not on `compactMobile`:
      // where drawSelection is on it sets `caret-color: transparent` to hide
      // the native caret behind its own, and re-colouring it there would
      // paint two.
      ...(isIphoneRuntime
        ? { caretColor: EDITOR_NATIVE_CARET_COLOR_BLOCK }
        : {}),
      // Padding too — the focus profile's measure only reads right with its
      // own generous top/bottom, and this rule was silently winning.
      ...(focusProfile ? {} : {
        padding: proseEditing
          ? (compactMobile ? '1.25rem 1.25rem' : '1.75rem 2rem')
          : (compactMobile ? '0.6rem 0.6rem 0.6rem 0.45rem' : '0.75rem 0.75rem 0.75rem 0.5rem'),
      }),
      whiteSpace: 'pre-wrap',
    },
    '.cm-gutters': {
      backgroundColor: 'transparent',
      border: 'none',
      minHeight: '100%',
      marginRight: compactMobile ? '0.25rem' : '0.4rem',
      paddingLeft: compactMobile ? '0.1rem' : '0.25rem',
      color: 'hsl(var(--muted-foreground))',
    },
    ...(focusProfile ? {} : {
      '.cm-cursor, .cm-dropCursor': {
        borderLeftColor: proseEditing ? 'hsl(var(--primary))' : 'hsl(var(--foreground))',
      },
    }),
    '.cm-lineNumbers .cm-gutterElement': {
      padding: '0 0.35rem 0 0',
    },
    // Selection tint: shared with every writing surface — see
    // editorCaretThemeBlock for why the selectors are shaped this way.
    ...EDITOR_SELECTION_THEME_SPEC_BLOCK,
    '.cm-focused': {
      outline: 'none',
    },
    '&.cm-focused': {
      outline: 'none',
    },
    ...inlineDiffThemeSpecBlock(compactMobile),
  })
}
