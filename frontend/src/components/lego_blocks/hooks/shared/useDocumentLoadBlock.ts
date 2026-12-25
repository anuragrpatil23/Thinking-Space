// Reads the open file, and reads it again when it changed: on Refresh, and when
// something else wrote it. Never writes, and never takes unsaved work off the
// screen. See docs/contracts/DURABILITY.md.

import { useCallback, useEffect, useRef, type Dispatch, type SetStateAction } from 'react'

import { useFileChangedElsewhereBlock } from '@/components/lego_blocks/hooks/shared/useFileChangedElsewhereBlock'
import { useJoinVersionsBlock } from '@/components/lego_blocks/hooks/shared/useJoinVersionsBlock'
import type { OpenFileBlock } from '@/components/lego_blocks/hooks/shared/useOpenFileBlock'
import { lastWordsAreInBlock } from '@/services/lego_blocks/units/openFilesBlock'
import { formulasReadyBlock } from '@/services/lego_blocks/integrations/markdownMathOnDemandBlock'
import { addGlobalSyncRefreshListenerBlock } from '@/services/lego_blocks/units/globalSyncRefreshBlock'
import {
  documentErrorWordsBlock,
  MarkdownDocumentConflictError,
  readMarkdownDocument,
} from '@/services/orchestrators/markdownDocumentsOrch'

const CHANGED_ON_DISK = 'This file changed on disk while you were editing.'
const changedOnDiskBlock = ({ mtime, hash, content }: { mtime: number; hash: string; content: string }) => (
  new MarkdownDocumentConflictError(CHANGED_ON_DISK, { currentMtime: mtime, currentHash: hash, currentContent: content })
)

/** The file, once its formulas can be set with it. */
async function readToShowBlock(path: string) {
  const data = await readMarkdownDocument(path, { includeHash: false })
  await formulasReadyBlock(data.content)
  return data
}

export function useDocumentLoadBlock({ path, initialMode, setMode, isEditing, hasChanges, isExcalidrawDoc, file, onLoad }: {
  path: string
  initialMode: 'view' | 'edit'
  setMode: Dispatch<SetStateAction<'view' | 'edit'>>
  isEditing: boolean
  /** Something typed or drawn that the file does not hold, asked at the moment it matters. */
  hasChanges: () => boolean
  isExcalidrawDoc: boolean
  file: OpenFileBlock
  /** A whole new read begins: what the page keeps beside the text starts over. Not for a change put in place. */
  onLoad: () => void
}) {
  const {
    known, setContent, setDraft, setBaseMtime, setBaseCtime, setBaseHash, setSizeBytes,
    setLoading, setError, setSaveError, setConflict,
  } = file
  const onLoadRef = useRef(onLoad)
  onLoadRef.current = onLoad
  // A read takes a moment, and typing or a save may begin during it: what is
  // true is asked when it is back, not when it was asked for.
  const pageRef = useRef({ isEditing, hasChanges, isExcalidrawDoc })
  pageRef.current = { isEditing, hasChanges, isExcalidrawDoc }
  const ask = useCallback(() => ({ ...known(), ...pageRef.current, hasChanges: pageRef.current.hasChanges() }), [known])
  const pathRef = useRef(path)
  pathRef.current = path

  const loadDocument = useCallback(async () => {
    setLoading(true)
    setError(null)
    setSaveError(null)
    setConflict(null)
    onLoadRef.current()
    try {
      await lastWordsAreInBlock(path)
      const data = await readToShowBlock(path)
      setContent(data.content)
      // Also when it is only shown: the editor's text is the file's unless someone typed
      setDraft(isExcalidrawDoc ? '' : data.content)
      setBaseMtime(data.mtime)
      setBaseCtime(data.ctime)
      setBaseHash(data.hash)
      setSizeBytes(data.size)
    } catch (err) {
      setError(documentErrorWordsBlock(err))
      // The editor's text stays: emptied here, a page that goes away in the same step took it for typed, and saved it.
      setContent(null)
      setBaseMtime(null)
      setBaseCtime(null)
      setBaseHash(null)
      setSizeBytes(0)
    } finally {
      setLoading(false)
    }
  }, [isExcalidrawDoc, path, setContent, setDraft, setBaseMtime, setBaseCtime, setBaseHash, setSizeBytes, setConflict, setError, setLoading, setSaveError])

  /** Unlike a whole new read this swaps the text in place: no loading state, so the reader keeps their place. */
  const reloadInPlace = useCallback(async (): Promise<boolean> => {
    const snap = ask()
    if (snap.isLoading || snap.isSaving || snap.hasConflict) return true
    if (snap.isEditing && snap.isExcalidrawDoc) return true
    // It could not be read before. A whole read then: with only its text put in place the editor stayed empty beside
    // it, and that emptiness was saved over the note.
    if (snap.content === null) {
      await loadDocument()
      return true
    }
    try {
      const current = await readMarkdownDocument(path)
      if (pathRef.current !== path) return true
      if (current.content === snap.content || current.hash === snap.baseHash) return true
      const now = ask()
      if (now.isSaving) return true
      // Saved here during the read
      if (current.content === now.content || current.hash === now.baseHash) return true
      if (now.isEditing && now.hasChanges) {
        setConflict(changedOnDiskBlock(current))
        setSaveError(CHANGED_ON_DISK)
        return true
      }
      const previous = now.content
      setContent(current.content)
      // Only follow the disk if the editor still holds what we last loaded —
      // a keystroke that landed during the read wins.
      setDraft(draft => (draft === previous ? current.content : draft))
      setBaseMtime(current.mtime)
      setBaseCtime(current.ctime)
      setBaseHash(current.hash)
      setSizeBytes(current.size)
      return true
    } catch {
      // Gone or unreadable mid-write — the next event (or refresh) retries.
      return false
    }
  }, [ask, loadDocument, path, setContent, setDraft, setBaseMtime, setBaseCtime, setBaseHash, setSizeBytes, setConflict, setSaveError])

  const joinVersions = useJoinVersionsBlock(path, () => {
    const snap = ask()
    return !snap.hasChanges && !snap.isSaving && !snap.hasConflict
  }, async () => { await reloadInPlace() })

  useEffect(() => {
    setMode(initialMode)
    void loadDocument().then(joinVersions)
  }, [initialMode, joinVersions, loadDocument, path, setMode])

  useEffect(() => {
    return addGlobalSyncRefreshListenerBlock(() => {
      const snap = ask()
      if (snap.isLoading || snap.isSaving || snap.hasConflict) return

      // In place: a whole new read takes the page away, and with it the caret, the undo and the keys pressed meanwhile.
      if (snap.content !== null && !(snap.isEditing && snap.isExcalidrawDoc)) {
        void reloadInPlace().then(async (isRead) => {
          // It cannot be read: that is said, unless something was typed meanwhile
          if (!isRead && !ask().hasChanges) await loadDocument()
        }).then(joinVersions)
        return
      }
      // A drawing with changes stays as it is: its own save notices another version.
      if (!snap.isEditing || !snap.hasChanges) void loadDocument().then(joinVersions)
    })
  }, [ask, joinVersions, loadDocument, reloadInPlace])

  // An edit made outside the app (an agent, Obsidian, iCloud) shows up without
  // a manual refresh. Unlike the refresh button this swaps content in place —
  // no loading state, so the reader keeps their scroll position. Unsaved work
  // is never overwritten: a dirty editor gets the conflict banner instead, and
  // an Excalidraw canvas being edited is left alone (the save path's
  // mtime/hash check still catches the change).
  useFileChangedElsewhereBlock(path, () => { void reloadInPlace() }, { onReturn: !isExcalidrawDoc })
}
