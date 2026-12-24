/** What react-codemirror's own set gives the markdown editor. Keep the object it returns (`useMemo`):
 *  a new one makes the library set up every extension again. */
export function editorBasicSetupBlock({ isIphoneRuntime, proseEditing }: { isIphoneRuntime: boolean; proseEditing: boolean }) {
  return {
    lineNumbers: !isIphoneRuntime && !proseEditing,
    highlightActiveLine: false,
    highlightActiveLineGutter: false,
    foldGutter: !isIphoneRuntime && !proseEditing,
    dropCursor: false,
    // iPhone keeps the *native* selection. `drawSelection` replaces it
    // with CM6's own div layer and makes `::selection` transparent, and
    // iOS hangs its grabbers off the real selection — so with it on you
    // get a highlight you cannot adjust, no handles, no loupe, and
    // rectangles that overhang the text (2026-08-01). Desktop keeps it:
    // it is what draws multiple ranges and the styled caret.
    drawSelection: !isIphoneRuntime,
    allowMultipleSelections: true,
    indentOnInput: true,
    bracketMatching: true,
    closeBrackets: true,
    autocompletion: false,
    // Replaced by `createSelectionMatchLayerBlock()` in `extensions`.
    highlightSelectionMatches: false,
  }
}
