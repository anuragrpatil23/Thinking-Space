import { useCallback, type RefObject } from 'react'
import { redo, undo } from '@codemirror/commands'
import { EditorView } from '@codemirror/view'

import type { EditorPatchFactoryBlock } from '@/components/lego_blocks/units/editorCommandsBlock'
import { smallestChangeBlock } from '@/components/lego_blocks/units/smallestChangeBlock'

/** What a button or a menu does to the note editor. Each gives the focus back to the text. */
export function useEditorActionsBlock(editorViewRef: RefObject<EditorView | null>) {
  const undoEdit = useCallback(() => {
    const view = editorViewRef.current
    if (!view) return
    undo(view)
    view.focus()
  }, [editorViewRef])

  const redoEdit = useCallback(() => {
    const view = editorViewRef.current
    if (!view) return
    redo(view)
    view.focus()
  }, [editorViewRef])

  const applyPatch = useCallback((patchFactory: EditorPatchFactoryBlock) => {
    const view = editorViewRef.current
    if (!view) return
    const state = view.state
    const { from, to } = state.selection.main
    const source = state.doc.toString()
    const patch = patchFactory(source, from, to)
    view.dispatch({
      // Only what differs: replacing the whole text would scroll the note and close its folds
      changes: smallestChangeBlock(source, patch.value),
      selection: {
        anchor: patch.start,
        head: patch.end,
      },
    })
    view.focus()
  }, [editorViewRef])

  const jumpToHeadingLine = useCallback((lineNumber: number) => {
    const view = editorViewRef.current
    if (!view) return
    const boundedLine = Math.max(1, Math.min(lineNumber, view.state.doc.lines))
    const line = view.state.doc.line(boundedLine)
    view.dispatch({
      selection: {
        anchor: line.from,
        head: line.from,
      },
      effects: EditorView.scrollIntoView(line.from, { y: 'center' }),
    })
    view.focus()
  }, [editorViewRef])

  return { undoEdit, redoEdit, applyPatch, jumpToHeadingLine }
}
