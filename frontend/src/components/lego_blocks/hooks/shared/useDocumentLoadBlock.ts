// Reads the open file, and reads it again when it changed: on Refresh, and when
// something else wrote it. Never writes, and never takes unsaved work off the
// screen. See docs/contracts/DURABILITY.md.

import { useCallback, useEffect, useRef, type Dispatch, type SetStateAction } from 'react'

import { useJoinVersionsBlock } from '@/components/lego_blocks/hooks/shared/useJoinVersionsBlock'
import type { OpenFileBlock } from '@/components/lego_blocks/hooks/shared/useOpenFileBlock'
import { subscribeExternalVaultChangesBlock } from '@/services/lego_blocks/integrations/vaultExternalChangeBlock'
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

export function useDocumentLoadBlock({ path, initialMode, setMode, isEditing, hasChanges, isExcalidrawDoc, file, onLoad }: {
  path: string
  initialMode: 'view' | 'edit'
  setMode: Dispatch<SetStateAction<'view' | 'edit'>>
  isEditing: boolean
  /** Something typed or drawn that the file does not hold. */
  hasChanges: boolean
  isExcalidrawDoc: boolean
  file: OpenFileBlock
  /** A whole new read begins: what the page keeps beside the text starts over. Not for a change put in place. */
  onLoad: () => void
}) {
  const {
    content, setContent, setDraft, baseMtime, setBaseMtime, setBaseCtime, baseHash, setBaseHash, setSizeBytes,
    loading, setLoading, setError, saving, autoSaving, setSaveError, conflict, setConflict,
  } = file
  const onLoadRef = useRef(onLoad)
  onLoadRef.current = onLoad
  // A read takes a moment, and typing or a save may begin during it: what is
  // true is asked when it is back, not when it was asked for.
  const latest = {
    isEditing, hasChanges, baseMtime, baseHash, content, loading, saving, autoSaving, hasConflict: conflict !== null, isExcalidrawDoc,
  }
  const latestRef = useRef(latest)
  latestRef.current = latest
  const pathRef = useRef(path)
  pathRef.current = path

  const loadDocument = useCallback(async (seedDraft = false) => {
    setLoading(true)
    setError(null)
    setSaveError(null)
    setConflict(null)
    onLoadRef.current()
    try {
      const data = await readMarkdownDocument(path, { includeHash: false })
      setContent(data.content)
      setDraft(seedDraft && !isExcalidrawDoc ? data.content : '')
      setBaseMtime(data.mtime)
      setBaseCtime(data.ctime)
      setBaseHash(data.hash)
      setSizeBytes(data.size)
    } catch (err) {
      setError(documentErrorWordsBlock(err))
      setContent(null)
      setDraft('')
      setBaseMtime(null)
      setBaseCtime(null)
      setBaseHash(null)
      setSizeBytes(0)
    } finally {
      setLoading(false)
    }
  }, [isExcalidrawDoc, path, setContent, setDraft, setBaseMtime, setBaseCtime, setBaseHash, setSizeBytes, setConflict, setError, setLoading, setSaveError])

  /** Unlike a whole new read this swaps the text in place: no loading state, so the reader keeps their place. */
  const reloadInPlace = useCallback(async () => {
    const snap = latestRef.current
    if (snap.loading || snap.saving || snap.autoSaving || snap.hasConflict) return
    if (snap.isEditing && snap.isExcalidrawDoc) return
    try {
      const current = await readMarkdownDocument(path)
      if (pathRef.current !== path) return
      if (current.content === snap.content || current.hash === snap.baseHash) return
      const now = latestRef.current
      if (now.saving || now.autoSaving) return
      if (now.isEditing && now.hasChanges) {
        setConflict(changedOnDiskBlock(current))
        setSaveError(CHANGED_ON_DISK)
        return
      }
      const previous = now.content
      setContent(current.content)
      // Only follow the disk if the editor still holds what we last loaded —
      // a keystroke that landed during the read wins.
      if (now.isEditing) setDraft(draft => (draft === previous ? current.content : draft))
      setBaseMtime(current.mtime)
      setBaseCtime(current.ctime)
      setBaseHash(current.hash)
      setSizeBytes(current.size)
    } catch {
      // Gone or unreadable mid-write — the next event (or refresh) retries.
    }
  }, [path, setContent, setDraft, setBaseMtime, setBaseCtime, setBaseHash, setSizeBytes, setConflict, setSaveError])

  const joinVersions = useJoinVersionsBlock(path, () => {
    const snap = latestRef.current
    return !snap.hasChanges && !snap.saving && !snap.autoSaving && !snap.hasConflict
  }, reloadInPlace)

  useEffect(() => {
    setMode(initialMode)
    void loadDocument(initialMode === 'edit').then(joinVersions)
  }, [initialMode, joinVersions, loadDocument, path, setMode])

  useEffect(() => {
    return addGlobalSyncRefreshListenerBlock(() => {
      const snap = latestRef.current
      if (snap.loading || snap.saving || snap.autoSaving || snap.hasConflict) return

      if (!snap.isEditing) {
        void loadDocument(false).then(joinVersions)
        return
      }

      if (!snap.hasChanges) {
        void loadDocument(true).then(joinVersions)
        return
      }

      if (snap.isExcalidrawDoc) return
      if (snap.baseMtime === null) return

      void (async () => {
        try {
          const current = await readMarkdownDocument(path)
          if (current.content === snap.content || current.hash === snap.baseHash) return
          setConflict(changedOnDiskBlock(current))
          setSaveError(CHANGED_ON_DISK)
        } catch {
          // ignore — surface on next save attempt
        }
      })()
    })
  }, [joinVersions, loadDocument, path, setConflict, setSaveError])

  // An edit made outside the app (an agent, Obsidian, iCloud) shows up without
  // a manual refresh. Unlike the refresh button this swaps content in place —
  // no loading state, so the reader keeps their scroll position. Unsaved work
  // is never overwritten: a dirty editor gets the conflict banner instead, and
  // an Excalidraw canvas being edited is left alone (the save path's
  // mtime/hash check still catches the change).
  useEffect(() => {
    let timer: number | null = null
    const samePath = (candidate: string) => candidate.replace(/\\/g, '/').replace(/^\.?\//, '')
    const target = samePath(path)
    const unsubscribe = subscribeExternalVaultChangesBlock(change => {
      if (change.kind !== 'change' && change.kind !== 'add') return
      if (change.relPath === null || samePath(change.relPath) !== target) return
      // Writers often save in a couple of steps; read once they settle.
      if (timer !== null) window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        timer = null
        void reloadInPlace()
      }, 300)
    })
    return () => {
      unsubscribe()
      if (timer !== null) window.clearTimeout(timer)
    }
  }, [path, reloadInPlace])
}
