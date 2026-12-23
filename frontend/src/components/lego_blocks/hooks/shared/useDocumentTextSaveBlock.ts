// Gets the text of an open document into its file, and keeps a draft of it
// until it is there. See docs/contracts/DURABILITY.md.
//
// The newest text is read from a ref, not from the render that asked for the
// save: a save takes a moment, typing goes on during it, and a document can be
// closed before the save is back. Give each document its own instance
// (`key={path}`): that is what saves the last words of the one that is left.

import { useCallback, useEffect, useRef } from 'react'

import { useNoteDraftJournalBlock } from '@/components/lego_blocks/hooks/shared/useNoteDraftJournalBlock'
import { keepTextAsDraftBlock } from '@/services/lego_blocks/integrations/keepTextAsDraftBlock'
import { saveMarkdownDocument } from '@/services/orchestrators/markdownDocumentsOrch'

export type DocumentTextSavedBlock = Awaited<ReturnType<typeof saveMarkdownDocument>>

interface DocumentTextStateBlock {
  path: string
  /** Being edited as text, and loaded. */
  editing: boolean
  draft: string
  content: string | null
  baseMtime: number | null
  baseHash: string | null
}

export function useDocumentTextSaveBlock(state: DocumentTextStateBlock, on: {
  start: () => void
  saved: (text: string, result: DocumentTextSavedBlock) => void
  failed: (error: unknown) => void
}) {
  const { path, editing, draft, content } = state
  const latest = useRef(state)
  latest.current = state
  const handlers = useRef(on)
  handlers.current = on
  const running = useRef<Promise<boolean> | null>(null)
  const journal = useNoteDraftJournalBlock()
  const journalled = useRef(false)

  const forgetDraft = useCallback(() => {
    if (!journalled.current) return
    journalled.current = false
    journal.resolve()
  }, [journal])

  useEffect(() => {
    if (!editing) return
    if (draft === content) { forgetDraft(); return }
    journalled.current = true
    journal.record({ content: draft, targetPath: path, createdTarget: false })
  }, [content, draft, editing, forgetDraft, journal, path])

  const isUnsaved = () => {
    const now = latest.current
    return now.editing && now.content !== null && now.baseMtime !== null && now.draft !== now.content
  }

  /** One write of the text as it is now; joins a write that is already running. */
  const saveOnce = useCallback((): Promise<boolean> => {
    if (running.current) return running.current
    if (!isUnsaved()) return Promise.resolve(true)
    const write = async (): Promise<boolean> => {
      const now = latest.current
      handlers.current.start()
      try {
        const result = await saveMarkdownDocument({
          path: now.path,
          content: now.draft,
          baseMtime: now.baseMtime!,
          baseHash: now.baseHash,
          baseContent: now.content,
        })
        // Given another document meanwhile: this answer is not about that one.
        if (latest.current.path !== now.path) return true
        latest.current = { ...latest.current, content: now.draft, baseMtime: result.mtime, baseHash: result.hash }
        handlers.current.saved(now.draft, result)
        if (latest.current.draft === now.draft) forgetDraft()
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
  }, [forgetDraft])

  /** Saves until the file holds everything typed, also during the save. False: it does not. */
  const saveAll = useCallback(async (): Promise<boolean> => {
    while (isUnsaved()) if (!(await saveOnce())) return false
    return true
  }, [saveOnce])

  /** The person takes the file's version over their own. Theirs stays as a draft, offered on New Note. */
  const setTextAside = useCallback(() => {
    if (!isUnsaved()) return
    keepTextAsDraftBlock(latest.current.draft, latest.current.path)
  }, [])

  // The draft first, then the file: whichever of the two fails, the other has the text.
  useEffect(() => {
    const leave = () => { if (isUnsaved()) void journal.flushDurable().then(saveAll) }
    window.addEventListener('pagehide', leave)
    return () => {
      window.removeEventListener('pagehide', leave)
      leave()
    }
  }, [journal, saveAll])

  return { saveOnce, saveAll, setTextAside }
}
