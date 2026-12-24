// The list of notes that opens on `[[` in the note editor. How it looks is
// `EditorWikilinkPickerBlock`.

import { useCallback, useEffect, useMemo, useState, type RefObject } from 'react'
import { EditorView } from '@codemirror/view'

import { UNIVERSAL_SEARCH_DROPDOWN_PRESET_BLOCK } from '@/components/lego_blocks/integrations/universalSearchPresetBlock'
import { wikilinkQueryBlock } from '@/components/lego_blocks/units/editorOpenQueryBlock'
import {
  toObsidianWikilinkTargetBlock,
  type WikilinkSuggestionBlock,
} from '@/services/lego_blocks/integrations/obsidianWikilinkBlock'
import { getWikilinkSuggestionsOrch } from '@/services/orchestrators/obsidianLinkOrch'

export function useWikilinkPickerBlock({ enabled, currentPath, editorViewRef }: {
  /** Off in a code file, where `[[` is code. */
  enabled: boolean
  currentPath: string
  editorViewRef: RefObject<EditorView | null>
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [suggestions, setSuggestions] = useState<WikilinkSuggestionBlock[]>([])
  const [loading, setLoading] = useState(false)

  const select = useCallback((suggestion: WikilinkSuggestionBlock) => {
    const view = editorViewRef.current
    if (!view) return

    const query = wikilinkQueryBlock(view.state)
    if (!query) return

    const target = toObsidianWikilinkTargetBlock(suggestion.target) || suggestion.target
    const hasClosingBrackets = view.state.sliceDoc(query.to, query.to + 2) === ']]'
    const insertValue = hasClosingBrackets ? target : `${target}]]`

    view.dispatch({
      changes: { from: query.from, to: query.to, insert: insertValue },
      // After the brackets: what is written next is not part of the link
      selection: { anchor: query.from + target.length + 2 },
    })
    view.focus()
    setOpen(false)
  }, [editorViewRef])

  const changeQuery = useCallback((nextQuery: string) => {
    const view = editorViewRef.current
    if (!view) return

    const query = wikilinkQueryBlock(view.state)
    if (!query) return

    view.dispatch({
      changes: { from: query.from, to: query.to, insert: nextQuery },
      selection: { anchor: query.from + nextQuery.length },
    })
    view.focus()
  }, [editorViewRef])

  useEffect(() => {
    if (!open) {
      setSuggestions([])
      setLoading(false)
      return
    }

    let canceled = false
    setLoading(true)
    void getWikilinkSuggestionsOrch({
      currentPath,
      query,
      limit: UNIVERSAL_SEARCH_DROPDOWN_PRESET_BLOCK.limit ?? 80,
    })
      .then((nextSuggestions) => {
        if (canceled) return
        setSuggestions(nextSuggestions)
      })
      .catch(() => {
        if (canceled) return
        setSuggestions([])
      })
      .finally(() => {
        if (canceled) return
        setLoading(false)
      })

    return () => {
      canceled = true
    }
  }, [currentPath, open, query])

  const listener = useMemo(() => EditorView.updateListener.of((update) => {
    const found = enabled ? wikilinkQueryBlock(update.state) : null
    setOpen(found !== null)
    setQuery(found?.query ?? '')
  }), [enabled])

  return {
    listener,
    picker: {
      open,
      query,
      suggestions,
      loading,
      onQueryChange: changeQuery,
      onSelect: select,
      onOpenChange: (next: boolean) => {
        setOpen(next)
        if (!next) editorViewRef.current?.focus()
      },
      onEscape: () => editorViewRef.current?.focus(),
    },
  }
}
