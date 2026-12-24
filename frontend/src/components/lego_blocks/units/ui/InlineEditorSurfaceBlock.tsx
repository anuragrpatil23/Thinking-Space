// The editing surface behind `InlineEditorBlock`: a small CodeMirror 6 view
// with the same caret, glide and selection as the New Note page
// (`editorCaretThemeBlock`), and nothing else of the note editor — no saving,
// no AI, no slash menu, no find. Type takes the page's own font, so a number in
// a table stays in the table's type.
//
// Not for mounting directly: it pulls CodeMirror, which must stay off the
// startup path (docs/contracts/STARTUP-PERFORMANCE.md). Use `InlineEditorBlock`,
// which loads this on demand.
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from 'react'
import { Compartment, EditorSelection, EditorState, Prec, type Extension } from '@codemirror/state'
import { EditorView, drawSelection, keymap, placeholder as cmPlaceholder } from '@codemirror/view'
import { defaultKeymap, history, historyKeymap, insertNewlineAndIndent } from '@codemirror/commands'
import { markdown } from '@codemirror/lang-markdown'
import { useUILayoutBlock } from '@/components/lego_blocks/hooks/shared/useUILayoutBlock'
import {
  EDITOR_GLIDE_CARET_THEME_SPEC_BLOCK,
  EDITOR_NATIVE_CARET_COLOR_BLOCK,
  EDITOR_SELECTION_THEME_SPEC_BLOCK,
  isIphoneEditorRuntimeBlock,
} from '@/components/lego_blocks/units/editorCaretThemeBlock'
import { createMarkdownSyntaxHidingExtensionBlock } from '@/components/lego_blocks/units/markdownSyntaxHidingExtensionBlock'
import type { InlineEditorBlockHandle, InlineEditorBlockProps } from './InlineEditorBlock'
import { smallestChangeBlock } from '@/components/lego_blocks/units/smallestChangeBlock'
import { cachedEditorThemeBlock } from '@/components/lego_blocks/units/editorThemeCacheBlock'

type SurfaceProps = Omit<InlineEditorBlockProps, 'surface'>

/** What the box says of itself. It changes while someone types (an error comes and goes), so it never builds the
 *  box anew: that would take the caret, and the next letters with it. */
function sayingsBlock({ ariaLabel, ariaLabelledBy, inputMode, ariaInvalid, multiline, placeholder, disabled }: Pick<SurfaceProps,
  'ariaLabel' | 'ariaLabelledBy' | 'inputMode' | 'ariaInvalid' | 'multiline' | 'placeholder' | 'disabled'>): Extension {
  return [
    EditorView.contentAttributes.of({
      ...(ariaLabel ? { 'aria-label': ariaLabel } : {}),
      ...(ariaLabelledBy ? { 'aria-labelledby': ariaLabelledBy } : {}),
      ...(inputMode ? { inputmode: inputMode } : {}),
      ...(ariaInvalid ? { 'aria-invalid': 'true' } : {}),
      'aria-multiline': multiline ? 'true' : 'false',
      role: 'textbox',
    }),
    placeholder ? cmPlaceholder(placeholder) : [],
    EditorView.editable.of(!disabled),
  ]
}

const InlineEditorSurfaceBlock = forwardRef<InlineEditorBlockHandle, SurfaceProps>(function InlineEditorSurfaceBlock({
  value,
  onChange,
  onCommit,
  onCancel,
  onBlur,
  placeholder,
  multiline = false,
  submitOn = 'enter',
  autoFocus = false,
  selectOnFocus = false,
  disabled = false,
  markdown: markdownMarks = true,
  ariaLabel,
  ariaLabelledBy,
  ariaInvalid = false,
  inputMode,
  className,
  style,
}, ref) {
  const hostRef = useRef<HTMLDivElement | null>(null)
  const viewRef = useRef<EditorView | null>(null)
  // Callbacks change every render; the view is built once. Read them through refs.
  const handlers = useRef({ onChange, onCommit, onCancel, onBlur })
  handlers.current = { onChange, onCommit, onCancel, onBlur }
  const said = useMemo(() => new Compartment(), [])
  const { layout } = useUILayoutBlock()
  const iphone = isIphoneEditorRuntimeBlock(layout)

  useImperativeHandle(ref, () => ({
    focus: () => viewRef.current?.focus(),
    getValue: () => viewRef.current?.state.doc.toString() ?? value,
  }), [value])

  const sayings = useMemo(
    () => sayingsBlock({ ariaLabel, ariaLabelledBy, inputMode, ariaInvalid, multiline, placeholder, disabled }),
    [ariaLabel, ariaLabelledBy, inputMode, ariaInvalid, multiline, placeholder, disabled],
  )

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    const current = () => viewRef.current?.state.doc.toString() ?? ''
    const commit = () => {
      if (!handlers.current.onCommit) return false
      handlers.current.onCommit(current())
      return true
    }

    // Enter/Esc are decided here, above CM's own keymap, and stop there: an Esc
    // that closes this box must not also close the page around it. CM's keymaps
    // do not fire mid-composition, so an IME candidate is never committed.
    const keys = keymap.of([
      { key: 'Escape', stopPropagation: true, run: () => { if (!handlers.current.onCancel) return false; handlers.current.onCancel(); return true } },
      { key: 'Mod-Enter', stopPropagation: true, run: commit },
      {
        key: 'Enter',
        stopPropagation: true,
        run: (view) => {
          if (!multiline || submitOn === 'enter') return commit() || !multiline
          return insertNewlineAndIndent(view)
        },
        shift: (view) => (multiline ? insertNewlineAndIndent(view) : true),
      },
    ])

    const extensions: Extension[] = [
      Prec.highest(keys),
      history(),
      keymap.of([...defaultKeymap, ...historyKeymap]),
      // iPhone keeps the native selection so iOS can show its grabbers and
      // loupe; everywhere else CM draws the caret, which is what glides.
      ...(iphone ? [] : [drawSelection()]),
      // Several lines wrap and grow; one line runs on sideways, as an <input> does.
      ...(multiline ? [EditorView.lineWrapping] : []),
      said.of(sayings),
      // One line means one line: a pasted paragraph becomes one line of words.
      ...(multiline ? [] : [EditorState.transactionFilter.of((tr) => {
        if (!tr.docChanged || !tr.newDoc.toString().includes('\n')) return tr
        const changes: { from: number; to: number; insert: string }[] = []
        tr.changes.iterChanges((fromA, toA, _fromB, _toB, inserted) => {
          changes.push({ from: fromA, to: toA, insert: inserted.toString().replace(/\s*\n\s*/g, ' ') })
        })
        return [{ changes, selection: tr.selection, scrollIntoView: tr.scrollIntoView }]
      })]),
      ...(markdownMarks
        ? [
            markdown(),
            // Dimmed `**` and `_` around the words they mark, as on New Note.
            createMarkdownSyntaxHidingExtensionBlock({ isEnabled: () => true, markerMode: () => 'dim' }),
          ]
        : []),
      EditorView.updateListener.of((update) => {
        if (update.docChanged) handlers.current.onChange?.(update.state.doc.toString())
        if (update.focusChanged && !update.view.hasFocus) handlers.current.onBlur?.(update.state.doc.toString())
      }),
      cachedEditorThemeBlock({
        '&': {
          backgroundColor: 'transparent',
          color: 'inherit',
          // The page's own type: a box in a table writes in the table's font.
          font: 'inherit',
          letterSpacing: 'inherit',
          textAlign: 'inherit',
        },
        '&.cm-focused': { outline: 'none' },
        '.cm-scroller': {
          fontFamily: 'inherit',
          lineHeight: 'inherit',
          ...(multiline
            ? { overflow: 'visible' }
            : { overflowX: 'auto', overflowY: 'hidden', scrollbarWidth: 'none' }),
          // Below 16px iOS zooms the page when the box takes focus.
          ...(iphone ? { fontSize: 'max(16px, 1em)' } : {}),
        },
        '.cm-content': {
          padding: '0',
          minHeight: '1lh',
          ...(multiline ? { whiteSpace: 'pre-wrap' } : {}),
          ...(iphone ? { caretColor: EDITOR_NATIVE_CARET_COLOR_BLOCK } : {}),
        },
        '.cm-line': multiline ? { padding: '0', overflowWrap: 'anywhere', wordBreak: 'break-word' } : { padding: '0' },
        '.cm-placeholder': { color: 'hsl(var(--muted-foreground) / 0.7)' },
        ...EDITOR_GLIDE_CARET_THEME_SPEC_BLOCK,
        ...EDITOR_SELECTION_THEME_SPEC_BLOCK,
      }),
    ]

    const view = new EditorView({
      parent: host,
      state: EditorState.create({ doc: value, extensions }),
    })
    viewRef.current = view
    if (autoFocus) {
      view.focus()
      const end = view.state.doc.length
      view.dispatch({ selection: selectOnFocus ? EditorSelection.range(0, end) : EditorSelection.cursor(end) })
    }
    // A <label> around the box focuses it, as it would an <input>: the label
    // cannot target a contenteditable by itself.
    const label = host.closest('label')
    const onLabelClick = (e: MouseEvent) => {
      if (!view.dom.contains(e.target as Node)) view.focus()
    }
    label?.addEventListener('click', onLabelClick)
    return () => {
      label?.removeEventListener('click', onLabelClick)
      view.destroy()
      viewRef.current = null
    }
    // The view is built once per shape; value and what it says of itself are synced below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [multiline, submitOn, markdownMarks, iphone])

  // A value changed from outside (a reset after saving, a record reloaded, a
  // caller that uppercases a ticker as it is typed) replaces only the part that
  // differs, so the caret keeps its place instead of jumping to the end; our
  // own typing coming back changes nothing.
  useEffect(() => {
    const view = viewRef.current
    if (!view) return
    const current = view.state.doc.toString()
    if (current === value) return
    view.dispatch({ changes: smallestChangeBlock(current, value) })
  }, [value])

  useEffect(() => {
    viewRef.current?.dispatch({ effects: said.reconfigure(sayings) })
  }, [sayings, said])

  return <div ref={hostRef} style={style} className={className} />
})

export default InlineEditorSurfaceBlock
