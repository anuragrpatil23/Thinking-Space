import { useCallback, useEffect, type RefObject } from 'react'
import type { EditorView } from '@codemirror/view'

import { buildMarkdownTableFromRowsBlock, detectAndParseDelimitedTableBlock } from '@/services/lego_blocks/units/markdownTableBlock'

/** Paste as Table, from the app's Edit menu: rows copied from a spreadsheet become a Markdown table. */
export function usePasteAsTableBlock(editorViewRef: RefObject<EditorView | null>) {
  const pasteAsTable = useCallback(async () => {
    const view = editorViewRef.current
    if (!view || !view.hasFocus) return
    if (typeof navigator === 'undefined' || !navigator.clipboard?.readText) return

    let pastedText = ''
    try {
      pastedText = await navigator.clipboard.readText()
    } catch {
      return
    }

    const parsedTable = detectAndParseDelimitedTableBlock(pastedText)
    if (!parsedTable) return

    const markdownTableText = buildMarkdownTableFromRowsBlock(parsedTable.rows)
    const { from, to } = view.state.selection.main
    view.dispatch({
      changes: { from, to, insert: markdownTableText },
      selection: { anchor: from + markdownTableText.length },
    })
    view.focus()
  }, [editorViewRef])

  useEffect(() => {
    if (typeof window === 'undefined') return
    const subscribe = window.electronAPI?.markdownEditorOnPasteAsTable
    if (!subscribe) return
    return subscribe(() => {
      void pasteAsTable()
    })
  }, [pasteAsTable])
}
