// The caret and the selection every writing surface in the app shares: the
// New Note page (`iaTypographyProfileBlock`), the note editor
// (`MarkdownRichEditorBlock`) and every small box (`InlineEditorSurfaceBlock`).
// One definition so a box in a table moves its caret exactly the way a note
// does. Not a theme on its own: spread these into an `EditorView.theme({...})`
// that also owns the font. Holds no font imports, so a surface that keeps the
// page's own type pays nothing for Plex Mono.

/** The caret's look and pace, once: the editors read them below, and a plain field through `nativeCaretBlock`. */
export const CARET_LOOK_BLOCK = {
  widthPx: 2.5,
  color: 'var(--ltm-explorer-selected-color, hsl(var(--primary)))',
  opacity: 0.8,
  acrossMs: 70,
  downMs: 100,
  ease: 'cubic-bezier(0.33, 1, 0.68, 1)',
  /** CodeMirror's: shown for the first half, gone for the second. */
  blinkMs: 1200,
  /** CodeMirror's: it stands this far before the place between two letters. */
  beforePx: 0.6,
} as const

/** The gliding caret. Needs `drawSelection` (CM6 draws `.cm-cursor` only then). */
export const EDITOR_GLIDE_CARET_THEME_SPEC_BLOCK = {
  // Thicker, iA-style caret in the user's own accent — `--ltm-explorer-selected-color`
  // is the "Selected item color" from Settings → Explorer, already published
  // on documentElement by App.tsx, so this needs no new plumbing and the
  // caret matches the highlight they picked.
  //
  // The transition is the "glide": CM6 positions the caret with inline
  // left/top, so animating those makes it slide between characters the way
  // iA Writer's does instead of teleporting. Horizontal is quicker than
  // vertical — a line change should feel like a step, not a swoop.
  '.cm-cursor, .cm-dropCursor': {
    borderLeftWidth: `${CARET_LOOK_BLOCK.widthPx}px`,
    borderLeftColor: CARET_LOOK_BLOCK.color,
    // Slightly translucent on purpose. CM's default hairline caret was never
    // pixel-aligned, so it antialiased across two columns and read as softer
    // than its own colour; widening it to 2.5px snapped it to whole pixels
    // and made it fully saturated. This puts that softness back as something
    // deliberate rather than an artifact of sub-pixel placement.
    opacity: String(CARET_LOOK_BLOCK.opacity),
    // easeOutCubic, not the quint this started as: quint dumps almost all the
    // travel into the first few milliseconds and then crawls, which reads as
    // a snap followed by a lag rather than one movement. Cubic spreads it.
    // 70ms horizontal (2026-07-31). `top` stays longer than `left` on purpose
    // — a line change moves the caret much further than a character does, so
    // matching durations would make vertical jumps look like teleports. Kept
    // at the same ~1.45x ratio the 90/130 pair had.
    transition: `left ${CARET_LOOK_BLOCK.acrossMs}ms ${CARET_LOOK_BLOCK.ease}, top ${CARET_LOOK_BLOCK.downMs}ms ${CARET_LOOK_BLOCK.ease}`,
  },
  // No soft-fade blink here, deliberately. CM6 does not blink `.cm-cursor` —
  // `drawSelection` animates the enclosing `.cm-cursorLayer` with a hard
  // `steps(1)` opacity toggle, and restarts it by writing `animationName`
  // (`cm-blink`/`cm-blink2`) as an *inline* style on every selection change.
  // Inline beats any stylesheet rule, so a fade declared here would be dead
  // CSS layered under a hard toggle. Changing the rate is a `drawSelection`
  // option; changing the shape means redefining the global `cm-blink`
  // keyframes, which would alter every editor in the app.
  //
  // Respect the OS setting — a gliding caret is the kind of motion people
  // turn this on to avoid.
  '@media (prefers-reduced-motion: reduce)': {
    '.cm-cursor, .cm-dropCursor': { transition: 'none' },
  },
} as const

/** The native caret's colour, for iPhone, which runs without `drawSelection`
 *  so iOS can own the selection (grabbers, loupe). Width, blink and glide are
 *  UIKit's there; only the colour is ours. Never set it where `drawSelection`
 *  is on: that hides the native caret with `caret-color: transparent`, and
 *  re-colouring it would paint two. */
export const EDITOR_NATIVE_CARET_COLOR_BLOCK = CARET_LOOK_BLOCK.color

/** Selection tint, riding the user's accent (see `--ltm-editor-selection` in
 *  styles/reading.css), so it belongs to the same family as the caret rather than
 *  being a second, unrelated colour. */
export const EDITOR_SELECTION_THEME_SPEC_BLOCK = {
  // The `.cm-editor` in these selectors is load-bearing, not decoration.
  // The rule this replaced was `'.cm-selectionBackground, ::selection'`,
  // and it never applied to a focused editor at all — every selection you
  // have ever seen here was CodeMirror's stock `#d7d4f0` lavender
  // (2026-08-22). `EditorView.theme()` prefixes a rule with ONE generated
  // class, and `@codemirror/view`'s base theme ships
  // `&light.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground`
  // where `&light` also resolves to one class — five classes against our
  // two, so the vendor default won on specificity no matter what order the
  // stylesheets mounted in. Matching its shape only ties at five (and a tie
  // is decided by StyleModule mount order, which is exactly the coin-flip
  // the `&` comment in MarkdownRichEditorBlock warns about); adding
  // `.cm-editor` — a class the editor root already carries — makes it six
  // and settles it.
  //
  // Focused and idle are split for the same reason CM6 splits them: a
  // fully-saturated block sitting in a pane you have clicked away from
  // competes with whatever you moved to.
  '&.cm-editor .cm-selectionLayer .cm-selectionBackground': {
    backgroundColor: 'var(--ltm-editor-selection-idle)',
    borderRadius: '2px',
  },
  '&.cm-editor.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground': {
    backgroundColor: 'var(--ltm-editor-selection)',
  },
  // iPhone runs without `drawSelection`, so there is no selection layer
  // there and the native selection is what shows — same tint, different
  // mechanism. Nothing in CM6 styles this, so it needs no specificity war.
  '&.cm-editor ::selection': {
    backgroundColor: 'var(--ltm-editor-selection)',
  },
} as const

/** iPhone runs the editors without `drawSelection` (see above). One test, so
 *  the note editor and the small boxes cannot disagree about it. */
export function isIphoneEditorRuntimeBlock(layout: { surface: string; mode: string }): boolean {
  if (layout.surface === 'capacitor-ios' && layout.mode === 'phone') return true
  if (typeof navigator === 'undefined') return false
  return /iPhone/i.test(navigator.userAgent)
}
