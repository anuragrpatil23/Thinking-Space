// Gets the text of an open document into its file, and keeps a draft of it
// until it is there. See docs/contracts/DURABILITY.md.
//
// The newest text is read from a ref, not from the render that asked for the
// save: a save takes a moment, typing goes on during it, and a document can be
// closed before the save is back. Give each document its own instance
// (`key={path}`): that is what saves the last words of the one that is left.

import { useCallback, useEffect, useRef, type MutableRefObject } from 'react'

import { useFilePlaceBlock } from '@/components/lego_blocks/hooks/shared/useFilePlaceBlock'
import { useNoteDraftJournalBlock } from '@/components/lego_blocks/hooks/shared/useNoteDraftJournalBlock'
import { keepTextAsDraftBlock } from '@/services/lego_blocks/integrations/keepTextAsDraftBlock'
import { resolveDraftBlock } from '@/services/lego_blocks/integrations/noteDraftJournalStoreBlock'
import { lastWordsOnTheirWayBlock } from '@/services/lego_blocks/units/openFilesBlock'
import { isDraftCoveredByDiskBlock } from '@/services/lego_blocks/units/noteDraftJournalBlock'
import { saveMarkdownDocument } from '@/services/orchestrators/markdownDocumentsOrch'

export type DocumentTextSavedBlock = Awaited<ReturnType<typeof saveMarkdownDocument>>

interface DocumentTextStateBlock {
  path: string
  /** Being edited as text, and loaded. */
  editing: boolean
  /** What is in the editor now. Not kept in a render: typing draws nothing. */
  typedRef: MutableRefObject<string>
  /** The same text, when it was last put on the page: only says that it may have changed. */
  draft: string
  /** Set here, called at every key. */
  onTypedRef?: MutableRefObject<() => void>
  /** What the file holds, when it was last put on the page: only says that it may have changed. */
  content: string | null
  /** What is known of the file now, also before the page is drawn with it. */
  known: () => { content: string | null; baseMtime: number | null; baseHash: string | null }
}

export function useDocumentTextSaveBlock(state: DocumentTextStateBlock, on: {
  start: () => void
  /** `known` has them from here on. */
  saved: (text: string, result: DocumentTextSavedBlock) => void
  failed: (error: unknown) => void
}) {
  const { path, editing, draft, content, typedRef, onTypedRef } = state
  const place = useFilePlaceBlock(path)
  const latest = useRef(state)
  latest.current = state
  const handlers = useRef(on)
  handlers.current = on
  const running = useRef<Promise<boolean> | null>(null)
  const journal = useNoteDraftJournalBlock()
  const journalled = useRef(false)
  /** Drafts of an earlier session, and the text of this document they were restored into. */
  const restored = useRef<{ id: string; text: string }[]>([])

  const forgetDraft = useCallback(() => {
    if (!journalled.current) return
    journalled.current = false
    journal.resolve()
  }, [journal])

  const keepDraft = useCallback(() => {
    const now = latest.current
    if (!now.editing) return
    const text = now.typedRef.current
    // Not read yet, or not to be read: there is no editor, so nothing was typed. What was before is not forgotten.
    const { content } = now.known()
    if (content === null) return
    if (text === content) { forgetDraft(); return }
    journalled.current = true
    journal.record({ content: text, targetPath: place.current, createdTarget: false })
  }, [forgetDraft, journal, place])

  // At every key, and when anything else put a text into the editor or read the file.
  useEffect(() => {
    if (!onTypedRef) return
    onTypedRef.current = keepDraft
    return () => { onTypedRef.current = () => {} }
  }, [keepDraft, onTypedRef])
  useEffect(() => { keepDraft() }, [content, draft, editing, keepDraft, path, typedRef])

  const isUnsaved = () => {
    const { editing, known, typedRef } = latest.current
    const { content, baseMtime } = known()
    return editing && content !== null && baseMtime !== null && typedRef.current !== content
  }

  /** One write of the text as it is now; joins a write that is already running. */
  const saveOnce = useCallback((): Promise<boolean> => {
    if (running.current) return running.current
    if (!isUnsaved()) return Promise.resolve(true)
    const write = async (): Promise<boolean> => {
      const now = latest.current
      const text = now.typedRef.current
      const { content, baseMtime, baseHash } = now.known()
      handlers.current.start()
      try {
        const result = await saveMarkdownDocument({
          path: place.current,
          content: text,
          baseMtime: baseMtime!,
          baseHash,
          baseContent: content,
        })
        // Given another document meanwhile: this answer is not about that one.
        if (latest.current.path !== now.path) return true
        handlers.current.saved(text, result)
        // Only once their words are in the file: a restore that was undone leaves its draft.
        restored.current = restored.current.filter(({ id, text: wanted }) => {
          if (!isDraftCoveredByDiskBlock(wanted, text)) return true
          void resolveDraftBlock(id)
          return false
        })
        if (latest.current.typedRef.current === text) forgetDraft()
        return true
      } catch (error) {
        if (latest.current.path === now.path) handlers.current.failed(error)
        return false
      } finally {
        running.current = null
      }
    }
    running.current = write()
    return running.current
  }, [forgetDraft, place])

  /** Saves until the file holds everything typed, also during the save. False: it does not. */
  const saveAll = useCallback(async (): Promise<boolean> => {
    while (isUnsaved()) if (!(await saveOnce())) return false
    return true
  }, [saveOnce])

  /** The person takes the file's version over their own. Theirs stays as a draft, offered on New Note
   *  and when this note is opened again. */
  const setTextAside = useCallback(() => {
    if (!isUnsaved()) return
    keepTextAsDraftBlock(latest.current.typedRef.current, place.current)
  }, [place])

  /** The text on screen now holds a draft of an earlier session, which goes when the file has it too. */
  const adoptDraft = useCallback((id: string, text: string) => { restored.current.push({ id, text }) }, [])

  // The draft first, then the file: whichever of the two fails, the other has the text.
  useEffect(() => {
    // A save that ran already may have been for the old name of the file, so one more after it.
    const leave = () => {
      if (isUnsaved()) lastWordsOnTheirWayBlock(place.current, journal.flushDurable().then(saveAll).then(isSaved => isSaved || saveAll()))
    }
    window.addEventListener('pagehide', leave)
    return () => {
      window.removeEventListener('pagehide', leave)
      leave()
    }
  }, [journal, place, saveAll])

  return { saveOnce, saveAll, setTextAside, adoptDraft, ownDraftId: journal.draftId }
}
