// Find in the note, inside the editor: lights up the query of the page's find bar
// and tells the page how many there are. The bar itself is the page's.

import { useEffect, useMemo, useRef, type RefObject } from 'react'
import { Prec, type Extension } from '@codemirror/state'
import { EditorView, keymap } from '@codemirror/view'

import {
  applyFindQueryBlock,
  createFindMatchLayerBlock,
  findMatchField,
  focusFindMatchBlock,
  stepFindMatchBlock,
} from '@/components/lego_blocks/units/findMatchLayerBlock'
import type { NoteFindQuery } from '@/services/lego_blocks/units/searchHighlightTermsBlock'

/** The extension that does it; null for an editor without find (`findQuery` undefined). */
export function useEditorFindBlock({ findQuery, onFindMatches, onFindRequest, editorViewRef }: {
  findQuery: NoteFindQuery | null | undefined
  onFindMatches?: (matches: { count: number; current: number }) => void
  onFindRequest?: () => void
  editorViewRef: RefObject<EditorView | null>
}): Extension | null {
  const findEnabled = findQuery !== undefined
  const onFindMatchesRef = useRef(onFindMatches)
  onFindMatchesRef.current = onFindMatches
  const onFindRequestRef = useRef(onFindRequest)
  onFindRequestRef.current = onFindRequest

  // Light up the note's find query. The view may mount a frame after this
  // effect; applying is idempotent, so try again then.
  useEffect(() => {
    if (!findEnabled) return undefined
    const apply = () => {
      const view = editorViewRef.current
      if (view) applyFindQueryBlock(view, findQuery ?? null)
    }
    apply()
    const frame = requestAnimationFrame(apply)
    return () => cancelAnimationFrame(frame)
  }, [editorViewRef, findEnabled, findQuery])

  return useMemo(() => (findEnabled ? [
    createFindMatchLayerBlock(),
    EditorView.updateListener.of((update) => {
      const before = update.startState.field(findMatchField, false)
      const after = update.state.field(findMatchField, false)
      if (!after || before === after) return
      onFindMatchesRef.current?.({ count: after.matches.length, current: after.current })
      // The note's text arrived after the query did: bring the first match in.
      if (before && before.matches.length === 0 && after.matches.length > 0) {
        requestAnimationFrame(() => focusFindMatchBlock(update.view, 0))
      }
    }),
    // Above CodeMirror's own search keymap: ⌘F opens the note's find bar.
    Prec.high(keymap.of([
      { key: 'Mod-f', run: () => { onFindRequestRef.current?.(); return Boolean(onFindRequestRef.current) } },
      { key: 'Mod-g', run: (view) => stepFindMatchBlock(view, 1) },
      { key: 'Shift-Mod-g', run: (view) => stepFindMatchBlock(view, -1) },
    ])),
  ] : null), [findEnabled])
}
