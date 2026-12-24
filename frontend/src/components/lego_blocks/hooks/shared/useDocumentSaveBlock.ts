// When an open document is saved, text or drawing: by itself soon after
// a change, at once on ⌘S, and before anything may leave the editor. How the bytes get into
// the file, and the draft kept until they are there, is useDocumentTextSaveBlock
// for text and useDrawingSaveBlock for a drawing. See docs/contracts/DURABILITY.md.

import { useEffect } from 'react'

import { useDocumentTextSaveBlock } from '@/components/lego_blocks/hooks/shared/useDocumentTextSaveBlock'
import type { useDrawingSaveBlock } from '@/components/lego_blocks/hooks/shared/useDrawingSaveBlock'
import type { OpenFileBlock } from '@/components/lego_blocks/hooks/shared/useOpenFileBlock'
import type { ExcalidrawSaveTriggerBlock } from '@/services/lego_blocks/units/excalidrawSaveGuardBlock'
import { MarkdownDocumentConflictError } from '@/services/orchestrators/markdownDocumentsOrch'

export function useDocumentSaveBlock({ path, isExcalidrawDoc, isEditing, hasTextChanges, file, drawing, onSaved }: {
  path: string
  isExcalidrawDoc: boolean
  isEditing: boolean
  hasTextChanges: boolean
  file: OpenFileBlock
  drawing: ReturnType<typeof useDrawingSaveBlock>
  onSaved?: (result: { output_path: string; revision_path: string | null }) => void
}) {
  const {
    content, setContent, draft, typedRef, onTypedRef, baseMtime, setBaseMtime, setBaseCtime, baseHash, setBaseHash, setSizeBytes,
    loading, error, saving, setSaving, autoSaving, setAutoSaving, setSaveError, conflict, setConflict, setLastSavedAt,
  } = file

  const { saveOnce, saveAll, setTextAside, adoptDraft, ownDraftId } = useDocumentTextSaveBlock({
    path, editing: isEditing && !isExcalidrawDoc, draft, typedRef, onTypedRef, content, baseMtime, baseHash,
  }, {
    start: () => { setSaveError(null); setConflict(null) },
    saved: (text, result) => {
      setContent(text)
      setBaseMtime(result.mtime)
      setBaseCtime(result.ctime)
      setBaseHash(result.hash)
      setSizeBytes(result.size)
      setLastSavedAt(Date.now())
      onSaved?.(result)
    },
    failed: (err) => {
      if (err instanceof MarkdownDocumentConflictError) setConflict(err)
      setSaveError(err instanceof Error ? err.message : 'Failed to save file')
    },
  })

  useEffect(() => {
    if (!isEditing || isExcalidrawDoc || loading || error || baseMtime === null) return
    if (!hasTextChanges || saving || autoSaving || conflict) return

    const timeoutId = window.setTimeout(() => {
      setAutoSaving(true)
      void saveOnce().finally(() => {
        setAutoSaving(false)
      })
    }, 900)

    return () => {
      window.clearTimeout(timeoutId)
    }
  }, [
    baseMtime,
    conflict,
    error,
    hasTextChanges,
    isEditing,
    isExcalidrawDoc,
    loading,
    saveOnce,
    saving,
    autoSaving,
    setAutoSaving,
  ])

  const save = async (trigger: ExcalidrawSaveTriggerBlock = 'explicit') => {
    if (baseMtime === null) return
    if (!isExcalidrawDoc) {
      setSaving(true)
      await saveAll()
      setSaving(false)
      return
    }
    await drawing.save(trigger)
  }

  // Write whatever is unsaved now, text or drawing. False means it is still
  // only in memory (and the journal), so nothing may leave editing.
  const saveNow = async (): Promise<boolean> => {
    if (baseMtime === null) return false
    if (isExcalidrawDoc) return drawing.saveNow()
    setSaving(true)
    try {
      return await saveAll()
    } finally {
      setSaving(false)
    }
  }

  return { save, saveNow, saveAll, setTextAside, adoptDraft, ownDraftId }
}
