// An open text file or drawing, read and edited: which of the two it is now, and
// every way from one to the other. Reading the file, saving it and a drawing's
// own save are a hook each and are put together here.
//
// Nothing leaves editing before what was typed or drawn is in the file. See
// docs/contracts/DURABILITY.md.

import { useEffect, useLayoutEffect, useRef, useState } from 'react'

import { useDocumentLoadBlock } from '@/components/lego_blocks/hooks/shared/useDocumentLoadBlock'
import { useDocumentSaveBlock } from '@/components/lego_blocks/hooks/shared/useDocumentSaveBlock'
import { useDrawingSaveBlock } from '@/components/lego_blocks/hooks/shared/useDrawingSaveBlock'
import { useNativeBackHandlerBlock } from '@/components/lego_blocks/hooks/shared/useNativeBackHandlerBlock'
import { useNativeChromeImmersionBlock } from '@/components/lego_blocks/hooks/shared/useNativeChromeImmersionBlock'
import { useOpenFileBlock } from '@/components/lego_blocks/hooks/shared/useOpenFileBlock'
import { useOpenFileToSaveBlock } from '@/components/lego_blocks/hooks/shared/useOpenFileToSaveBlock'
import type { DocumentKindBlock } from '@/components/lego_blocks/units/documentKindBlock'
import type { SaveStatusKindBlock } from '@/services/lego_blocks/units/saveLocationBlock'

export type DocumentEditingBlock = ReturnType<typeof useDocumentEditingBlock>

/** Escape does what Done does. It gives way to whatever already took the key,
 *  such as CodeMirror closing its find panel (the event is then defaultPrevented). */
function useEscapeIsDone(isOn: boolean, finishEditing: () => Promise<void>) {
  const finishEditingRef = useRef(finishEditing)
  finishEditingRef.current = finishEditing
  useEffect(() => {
    if (!isOn) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return
      event.preventDefault()
      void finishEditingRef.current()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isOn])
}

export function useDocumentEditingBlock({ path, kind, active, initialMode, isIosSurface, onSaved, onClose, onStartEditing }: {
  path: string
  kind: DocumentKindBlock
  active: boolean
  initialMode: 'view' | 'edit'
  isIosSurface: boolean
  onSaved?: (result: { output_path: string; revision_path: string | null }) => void
  onClose?: () => void
  /** Editing begins: what belongs to reading goes away. */
  onStartEditing: () => void
}) {
  const { isExcalidrawDoc, isLinkedDocument } = kind
  const [mode, setMode] = useState(initialMode)
  const isEditing = mode === 'edit'
  const file = useOpenFileBlock()
  const {
    setContent, setDraft, hasTyped, baseMtime, setBaseMtime, setBaseHash,
    loading, error, saving, autoSaving, setAutoSaving, saveError, setSaveError, conflict, setConflict,
  } = file
  /** The line over the document: a link that leads nowhere, a file that could not be opened elsewhere. */
  const [navigationError, setNavigationError] = useState<string | null>(null)
  const [showAiPanel, setShowAiPanel] = useState(false)
  /** The drawing is edited with the whole window. */
  const [excalidrawImmersive, setExcalidrawImmersive] = useState(false)
  // The native iOS bar would cover that editor's header: it is over every web layer.
  useNativeChromeImmersionBlock(excalidrawImmersive)
  const drawing = useDrawingSaveBlock({ path, isExcalidrawDoc, isEditing, isIosSurface, file, onSaved })

  const hasTextChanges = isEditing && hasTyped
  const hasChanges = isExcalidrawDoc ? (isEditing && drawing.hasChanges) : hasTextChanges

  const { save: handleSave, saveNow: flushEdits, saveAll, setTextAside, adoptDraft, ownDraftId } = useDocumentSaveBlock({
    path, isExcalidrawDoc, isEditing, hasTextChanges, file, drawing, onSaved,
  })

  useDocumentLoadBlock({
    path, initialMode, setMode, isEditing, isExcalidrawDoc, file,
    hasChanges: () => isEditing && (isExcalidrawDoc ? drawing.hasChangesNow.current : file.known().hasTyped),
    onLoad: () => {
      setNavigationError(null)
      setExcalidrawImmersive(false)
      drawing.startOver()
    },
  })

  useEffect(() => {
    if (!excalidrawImmersive) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setExcalidrawImmersive(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [excalidrawImmersive])

  const startEditing = () => {
    if (loading || error || isLinkedDocument) return
    onStartEditing()
    setMode('edit')
    // As it is now: the text last drawn may be older than the file, and would be saved over it
    setDraft(isExcalidrawDoc ? '' : (file.known().content ?? ''))
    setShowAiPanel(false)
    setSaveError(null)
    setNavigationError(null)
    setConflict(null)
    setExcalidrawImmersive(isExcalidrawDoc)
    drawing.editRequested()
  }

  /** Opens the editor on the words of a draft. Nothing is written before the editor's own save. */
  const restoreDraft = (draftId: string, text: string, onDisk: { content: string; mtime: number; hash: string }) => {
    if (!isEditing) startEditing()
    setNavigationError(null)
    setContent(onDisk.content)
    setBaseMtime(onDisk.mtime)
    setBaseHash(onDisk.hash)
    setDraft(text)
    adoptDraft(draftId, text)
  }

  const useLatestConflictVersion = () => {
    if (!conflict) return
    setTextAside()
    drawing.takeOtherVersion()
    setContent(conflict.currentContent)
    setDraft(isExcalidrawDoc ? '' : conflict.currentContent)
    setBaseMtime(conflict.currentMtime)
    setBaseHash(conflict.currentHash)
    setSaveError(null)
    setConflict(null)
    setExcalidrawImmersive(false)
  }

  // Done = save, then back to the reading view. Nothing is written on the way
  // back: the file may by then hold someone else's edit.
  const finishEditing = async () => {
    if (!await flushEdits()) return
    drawing.leave()
    setMode('view')
    setSaveError(null)
    setConflict(null)
    setShowAiPanel(false)
    setAutoSaving(false)
    setNavigationError(null)
    setExcalidrawImmersive(false)
  }

  // Typed after Done, before the editor was off the screen: the editor stays, with that word in it.
  const { known, showTyped } = file
  useLayoutEffect(() => {
    if (isEditing || isExcalidrawDoc || !known().hasTyped) return
    showTyped()
    setMode('edit')
  }, [isEditing, isExcalidrawDoc, known, showTyped])

  // The iPhone's Back out of a drawing being edited is its Done: saved first, and still open if it could not be.
  useNativeBackHandlerBlock({
    active: active && isEditing && isExcalidrawDoc, route: '/thinking-space',
    onBack: async () => { await finishEditing(); return false as const },
  })

  /** False while what was typed could not be put in the file. */
  const saveBeforeLeaving = async () => !isEditing || baseMtime === null || await flushEdits()
  useOpenFileToSaveBlock(path, saveBeforeLeaving, isEditing)
  // ✕ closes the note from either view.
  const closeDocument = async () => {
    if (await saveBeforeLeaving()) onClose?.()
  }

  useEscapeIsDone(active && isEditing && !isExcalidrawDoc, finishEditing)

  const saveStatus: SaveStatusKindBlock = !isEditing
    ? 'idle'
    : (saving || autoSaving)
      ? 'saving'
      : saveError
        ? 'failed'
        : hasChanges ? 'pending' : 'saved'

  return {
    file, drawing, isEditing, saveStatus,
    navigationError, setNavigationError, showAiPanel, setShowAiPanel, excalidrawImmersive, setExcalidrawImmersive,
    handleSave, saveAll, ownDraftId, restoreDraft, useLatestConflictVersion,
    startEditing, finishEditing, saveBeforeLeaving, closeDocument,
  }
}
