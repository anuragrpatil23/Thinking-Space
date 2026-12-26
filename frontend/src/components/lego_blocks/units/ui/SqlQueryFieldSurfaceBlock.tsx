// The editing surface behind `SqlQueryFieldBlock`: CodeMirror 6 with SQL
// colours, completion of the tables and columns it is given, Ctrl/⌘+Enter to
// run, and the line a problem is on marked. Not for mounting directly: it pulls
// CodeMirror, which stays off the startup path; SqlQueryFieldBlock loads it.
import { useEffect, useRef } from 'react'
import { Compartment, EditorState, Prec, StateEffect, StateField, type Extension } from '@codemirror/state'
import { Decoration, EditorView, drawSelection, keymap, placeholder as cmPlaceholder, type DecorationSet } from '@codemirror/view'
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands'
import { autocompletion, completionKeymap } from '@codemirror/autocomplete'
import { syntaxHighlighting } from '@codemirror/language'
import { sql, StandardSQL } from '@codemirror/lang-sql'
import { cachedEditorThemeBlock } from '@/components/lego_blocks/units/editorThemeCacheBlock'
import { EDITOR_GLIDE_CARET_THEME_SPEC_BLOCK, EDITOR_SELECTION_THEME_SPEC_BLOCK } from '@/components/lego_blocks/units/editorCaretThemeBlock'
import { EDITOR_SYNTAX_COLOURS_BLOCK } from '@/components/lego_blocks/units/editorSyntaxColoursBlock'
import type { SqlQueryFieldBlockProps } from './SqlQueryFieldBlock'
import { grownSizeBlock } from '@/services/lego_blocks/units/systemTextSizeBlock'

const markLine = StateEffect.define<number | null>()
const problemLine = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(marks, transaction) {
    let next = marks.map(transaction.changes)
    for (const effect of transaction.effects) {
      if (!effect.is(markLine)) continue
      const line = effect.value
      next = line && line <= transaction.state.doc.lines
        ? Decoration.set([Decoration.line({ class: 'cm-sql-problem-line' }).range(transaction.state.doc.line(line).from)])
        : Decoration.none
    }
    return next
  },
  provide: field => EditorView.decorations.from(field),
})

const schemaOf = (tables: SqlQueryFieldBlockProps['tables']) => Object.fromEntries((tables ?? []).map(table => [table.name, table.columns]))

export default function SqlQueryFieldSurfaceBlock({ value, onChange, onRun, tables, problem, placeholder = 'SELECT * FROM …', minLines = 4, ariaLabel = 'SQL query' }: SqlQueryFieldBlockProps) {
  const hostRef = useRef<HTMLDivElement>(null)
  const viewRef = useRef<EditorView | null>(null)
  const handlers = useRef({ onChange, onRun })
  handlers.current = { onChange, onRun }
  const language = useRef(new Compartment())

  useEffect(() => {
    if (!hostRef.current) return
    const extensions: Extension[] = [
      history(),
      drawSelection(),
      language.current.of(sql({ dialect: StandardSQL, schema: schemaOf(tables), upperCaseKeywords: true })),
      syntaxHighlighting(EDITOR_SYNTAX_COLOURS_BLOCK),
      autocompletion({ activateOnTyping: true }),
      problemLine,
      Prec.highest(keymap.of([{ key: 'Mod-Enter', run: (view) => { handlers.current.onRun?.(view.state.doc.toString()); return true } }])),
      keymap.of([...completionKeymap, ...defaultKeymap, ...historyKeymap]),
      cmPlaceholder(placeholder),
      EditorView.lineWrapping,
      EditorView.contentAttributes.of({ 'aria-label': ariaLabel, spellcheck: 'false', autocapitalize: 'off', autocorrect: 'off' }),
      EditorView.updateListener.of((update) => { if (update.docChanged) handlers.current.onChange(update.state.doc.toString()) }),
      cachedEditorThemeBlock({
        '&': { fontSize: grownSizeBlock(14) },
        '&.cm-focused': { outline: 'none' },
        '.cm-scroller': { fontFamily: 'var(--font-mono, ui-monospace, SFMono-Regular, Menlo, monospace)', lineHeight: '1.55' },
        '.cm-content': { minHeight: `${minLines * 1.55}em`, padding: '10px 0' },
        '.cm-line': { padding: '0 12px' },
        '.cm-sql-problem-line': { backgroundColor: 'hsl(var(--destructive) / 0.10)' },
        '.cm-tooltip-autocomplete': { fontFamily: 'var(--font-mono, ui-monospace, monospace)' },
        ...EDITOR_GLIDE_CARET_THEME_SPEC_BLOCK,
        ...EDITOR_SELECTION_THEME_SPEC_BLOCK,
      }),
    ]
    const view = new EditorView({ parent: hostRef.current, state: EditorState.create({ doc: value, extensions }) })
    viewRef.current = view
    return () => { view.destroy(); viewRef.current = null }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps -- built once; value, tables and problem follow below

  useEffect(() => {
    const view = viewRef.current
    if (view && view.state.doc.toString() !== value) view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: value } })
  }, [value])

  useEffect(() => {
    viewRef.current?.dispatch({ effects: language.current.reconfigure(sql({ dialect: StandardSQL, schema: schemaOf(tables), upperCaseKeywords: true })) })
  }, [tables])

  useEffect(() => {
    viewRef.current?.dispatch({ effects: markLine.of(problem?.line ?? null) })
  }, [problem])

  return <div ref={hostRef} className="min-w-0" />
}
