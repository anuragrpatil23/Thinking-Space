// What is known of the text file that is open: its text as read, what is typed
// over it, which version on disk that was, and how its last read and save went.
//
// Loading (useDocumentLoadBlock) and saving both set these, which is why they
// stand here and in neither. Nothing here acts by itself.
//
// What is typed is NOT state: a key must not draw the page again. It is in
// `typedRef` at once, and there the journal and every save read it. The page
// hears `hasTyped` turn, and `draft`, the same text, once the typing pauses:
// that one is for looking at (properties, outline) and never for saving.

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type SetStateAction } from 'react'

import { useStateNowBlock } from '@/components/lego_blocks/hooks/shared/useStateNowBlock'
import { editorLineEndingsBlock, restoreLineEndingsBlock } from '@/services/lego_blocks/units/lineEndingsBlock'
import { rebaseBufferOntoWriteBlock } from '@/services/lego_blocks/units/noteComposerBlock'
import type { MarkdownDocumentConflictError } from '@/services/orchestrators/markdownDocumentsOrch'

/** How long typing rests before the page is told the text. */
const TYPING_REST_MS = 400

export function useOpenFileBlock() {
  /** The text the file holds, as far as this page knows. Null until it is read. */
  const [content, putContent] = useState<string | null>(null)
  const contentRef = useRef<string | null>(null)
  /** The text in the editor, as of the last pause in typing. Empty for a drawing, whose changes are on its canvas. */
  const [draft, putDraft] = useState('')
  /** The text in the editor, now. */
  const typedRef = useRef('')
  /** `typedRef` is not what the file holds. */
  const [hasTyped, setHasTyped] = useState(false)
  /** Goes up when the text was changed by something other than typing: the editor takes `draft` in only then. */
  const [draftTurn, setDraftTurn] = useState(0)
  const turnRef = useRef(0)
  /** The turn the editor has on screen. The editor's own layout effect runs before this one. */
  const shownTurnRef = useRef(0)
  useLayoutEffect(() => { shownTurnRef.current = draftTurn }, [draftTurn])
  /** Called at every key, for the journal. */
  const onTypedRef = useRef<() => void>(() => {})
  const restRef = useRef<number | undefined>(undefined)

  const setContent = useCallback((next: string | null) => {
    contentRef.current = next
    putContent(next)
    setHasTyped(next !== null && typedRef.current !== next)
  }, [])

  /** Puts a text into the editor: the file's, a restored one, one with other properties. */
  const setDraft = useCallback((next: SetStateAction<string>) => {
    const text = typeof next === 'function' ? next(typedRef.current) : next
    window.clearTimeout(restRef.current)
    if (text !== typedRef.current) {
      typedRef.current = text
      turnRef.current += 1
      setDraftTurn(turnRef.current)
    }
    putDraft(text)
    setHasTyped(contentRef.current !== null && text !== contentRef.current)
  }, [])

  /** What the editor now holds, from the editor itself, and what it held before that key. */
  const typeDraft = useCallback((text: string, before?: () => string) => {
    if (before && turnRef.current !== shownTurnRef.current) {
      // Another text is on its way to the editor: the key goes onto that one, and not the old text over it.
      const joined = rebaseBufferOntoWriteBlock({
        submitted: editorLineEndingsBlock(before()), onDisk: editorLineEndingsBlock(typedRef.current), current: editorLineEndingsBlock(text),
      })
      setDraft(restoreLineEndingsBlock(typedRef.current, joined))
      onTypedRef.current()
      return
    }
    typedRef.current = text
    onTypedRef.current()
    setHasTyped(contentRef.current !== null && text !== contentRef.current)
    window.clearTimeout(restRef.current)
    restRef.current = window.setTimeout(() => putDraft(typedRef.current), TYPING_REST_MS)
  }, [setDraft])

  /** Tells the page the text now, without waiting for the pause. */
  const showTyped = useCallback(() => {
    window.clearTimeout(restRef.current)
    putDraft(typedRef.current)
  }, [])

  useEffect(() => () => window.clearTimeout(restRef.current), [])

  const [baseMtime, setBaseMtime, baseMtimeNow] = useStateNowBlock<number | null>(null)
  const [baseCtime, setBaseCtime] = useState<number | null>(null)
  const [baseHash, setBaseHash, baseHashNow] = useStateNowBlock<string | null>(null)
  const [sizeBytes, setSizeBytes] = useState(0)
  const [loading, setLoading, loadingNow] = useStateNowBlock(true)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving, savingNow] = useStateNowBlock(false)
  const [autoSaving, setAutoSaving, autoSavingNow] = useStateNowBlock(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  /** Set while the file holds another text than the one that was opened: nothing is saved until the person chooses. */
  const [conflict, setConflict, conflictNow] = useStateNowBlock<MarkdownDocumentConflictError | null>(null)
  /** For the hover on the status line. */
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null)

  /** What is known now, and not when the page was last drawn. A save that is over but not drawn yet looked like
   *  someone else's: the page said "changed on disk" of its own words, and saved nothing more (2026-12-25). */
  const known = useCallback(() => ({
    content: contentRef.current,
    hasTyped: contentRef.current !== null && typedRef.current !== contentRef.current,
    baseMtime: baseMtimeNow.current,
    baseHash: baseHashNow.current,
    isLoading: loadingNow.current,
    isSaving: savingNow.current || autoSavingNow.current,
    hasConflict: conflictNow.current !== null,
  }), [autoSavingNow, baseHashNow, baseMtimeNow, conflictNow, loadingNow, savingNow])

  return {
    known, content, setContent, draft, setDraft, typeDraft, showTyped, typedRef, hasTyped, draftTurn, onTypedRef, baseMtime, setBaseMtime, baseCtime, setBaseCtime, baseHash, setBaseHash, sizeBytes, setSizeBytes,
    loading, setLoading, error, setError, saving, setSaving, autoSaving, setAutoSaving,
    saveError, setSaveError, conflict, setConflict, lastSavedAt, setLastSavedAt,
  }
}

export type OpenFileBlock = ReturnType<typeof useOpenFileBlock>
