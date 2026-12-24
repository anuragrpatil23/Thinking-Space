// An AI suggestion reviewed in the note itself, part by part. While it lasts the
// editor is read-only and its text is the original with the accepted parts in it.

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import type { EditorView } from '@codemirror/view'

import { inlineDiffDecorationsBlock } from '@/components/lego_blocks/units/inlineDiffWidgetBlock'
import {
  buildInlineTextDiffSessionBlock,
  renderInlineTextDiffBlock,
  type InlineTextDiffDecisionBlock,
  type InlineTextDiffSessionBlock,
} from '@/services/lego_blocks/units/inlineTextDiffBlock'

export type InlineDiffReviewBlock = ReturnType<typeof useInlineDiffReviewBlock>

/** `session` is the editor's: its text (`value`) follows the typing only while there is one. */
export function useInlineDiffReviewBlock({ session, setSession, value, onChange, editorViewRef }: {
  session: InlineTextDiffSessionBlock | null
  setSession: (next: InlineTextDiffSessionBlock | null | ((now: InlineTextDiffSessionBlock | null) => InlineTextDiffSessionBlock | null)) => void
  value: string
  onChange: (next: string) => void
  editorViewRef: RefObject<EditorView | null>
}) {
  const [decisions, setDecisions] = useState<Record<string, InlineTextDiffDecisionBlock>>({})
  const render = useMemo(() => (session ? renderInlineTextDiffBlock(session, decisions) : null), [decisions, session])

  // Typing in a box draws all of them again, which would scroll the note.
  const scrollRef = useRef<{ top: number; left: number } | null>(null)
  useLayoutEffect(() => {
    const pending = scrollRef.current
    if (!pending) return
    const view = editorViewRef.current
    if (view) {
      view.scrollDOM.scrollTop = pending.top
      view.scrollDOM.scrollLeft = pending.left
    }
    scrollRef.current = null
  }, [editorViewRef, session])

  const updateAfterLines = useCallback((hunkId: string, nextAfterLines: string[]) => {
    const currentHunk = session?.hunks.find(hunk => hunk.id === hunkId)
    if (!currentHunk) return
    if (currentHunk.afterLines.join('\n') === nextAfterLines.join('\n')) return

    const view = editorViewRef.current
    if (view) {
      scrollRef.current = {
        top: view.scrollDOM.scrollTop,
        left: view.scrollDOM.scrollLeft,
      }
    }

    setSession((prev) => {
      if (!prev) return prev
      const nextHunks = prev.hunks.map((hunk) => {
        if (hunk.id !== hunkId) return hunk
        return { ...hunk, afterLines: nextAfterLines }
      })
      return { ...prev, hunks: nextHunks }
    })
  }, [editorViewRef, session, setSession])

  useEffect(() => {
    if (render && value !== render.content) onChange(render.content)
  }, [onChange, render, value])

  const decorations = useMemo(() => {
    if (!render) return null
    const decide = (decision: InlineTextDiffDecisionBlock) => (hunkId: string) => {
      setDecisions(prev => ({ ...prev, [hunkId]: decision }))
    }
    return inlineDiffDecorationsBlock(value, render, {
      onAccept: decide('accepted'),
      onReject: decide('rejected'),
      onReset: decide('pending'),
      onUpdateAfterLines: updateAfterLines,
    })
  }, [render, updateAfterLines, value])

  const end = () => {
    setSession(null)
    setDecisions({})
  }
  const decideAll = (decision: InlineTextDiffDecisionBlock) => {
    if (session?.hunks.length) setDecisions(Object.fromEntries(session.hunks.map(({ id }) => [id, decision])))
  }

  return {
    /** Null when nothing is under review. */
    render,
    decorations,
    start: (original: string, suggested: string) => {
      const next = buildInlineTextDiffSessionBlock(original, suggested)
      if (next.hunks.length === 0) {
        if (value !== suggested) onChange(suggested)
        return
      }
      setSession(next)
      setDecisions({})
      if (value !== original) onChange(original)
    },
    acceptAll: () => decideAll('accepted'),
    rejectAll: () => decideAll('rejected'),
    /** Everything but the rejected parts, and the review is over. */
    acceptRest: () => {
      if (!session) return
      const { content } = renderInlineTextDiffBlock(session, Object.fromEntries(session.hunks.map(
        ({ id }) => [id, decisions[id] === 'rejected' ? 'rejected' as const : 'accepted' as const],
      )))
      if (value !== content) onChange(content)
      end()
    },
    finish: end,
    cancel: () => {
      if (session && value !== session.originalContent) onChange(session.originalContent)
      end()
    },
  }
}
