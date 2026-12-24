import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useOpenFileToSaveBlock } from '@/components/lego_blocks/hooks/shared/useOpenFileToSaveBlock'
import { useSaveOnLeaveBlock } from '@/components/lego_blocks/hooks/shared/useSaveOnLeaveBlock'
import { useTableReadAgainBlock } from '@/components/lego_blocks/hooks/shared/useTableReadAgainBlock'
import type { TableDocumentBlock as TableDocumentModelBlock } from '@/services/lego_blocks/units/tableDocumentSchemaBlock'
import { cloneDocumentBlock, sameTableBlock, unsavedTableTextBlock, withOpenSheetBlock } from '@/services/lego_blocks/units/tableDocumentEditBlock'
import { readTableDocument, saveTableDocument, TableDocumentConflictError } from '@/services/orchestrators/tableDocumentsOrch'

/* A table and its file: reading it, the copy being edited, and getting that
   copy into the file, by Save or on the way out. docs/contracts/DURABILITY.md. */
export function useTableFileBlock({ path, initialMode, onSaved }: {
  path: string
  initialMode: 'view' | 'edit'
  onSaved?: (result: { output_path: string; revision_path: string | null }) => void
}) {
  const [isEditing, setIsEditing] = useState(initialMode === 'edit')
  /** As it is in the file. */
  const [document, setDocument] = useState<TableDocumentModelBlock | null>(null)
  /** As it is on the page. */
  const [draft, setDraft] = useState<TableDocumentModelBlock | null>(null)
  const draftRef = useRef(draft)
  draftRef.current = draft
  /** The draft the last save wrote: known at once, before the page is drawn with it. */
  const writtenRef = useRef<TableDocumentModelBlock | null>(null)
  const [base, setBase] = useState<{ mtime: number; hash: string | null } | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [conflict, setConflict] = useState<TableDocumentConflictError | null>(null)
  const [saved, setSaved] = useState(false)

  const forgetOutcome = useCallback(() => {
    setSaveError(null)
    setConflict(null)
    setSaved(false)
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    forgetOutcome()
    try {
      const read = await readTableDocument(path)
      setDocument(read.document)
      setDraft(read.document)
      setBase({ mtime: read.mtime, hash: read.hash })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load table')
      setDocument(null)
      setDraft(null)
      setBase(null)
    } finally {
      setLoading(false)
    }
  }, [forgetOutcome, path])

  useEffect(() => {
    setIsEditing(initialMode === 'edit')
    void load()
  }, [initialMode, load])

  const hasChanges = useMemo(() => !!draft && !!document && !sameTableBlock(draft, document), [draft, document])

  const change = useCallback((updater: (current: TableDocumentModelBlock) => TableDocumentModelBlock) => {
    setDraft((current) => (current ? updater(current) : current))
    setSaved(false)
  }, [])

  const save = useCallback(async (): Promise<boolean> => {
    if (!draft || !base) return false
    setSaving(true)
    forgetOutcome()
    try {
      const result = await saveTableDocument({ path, document: draft, baseMtime: base.mtime, baseHash: base.hash })
      writtenRef.current = draft
      setDocument(result.document)
      setBase({ mtime: result.mtime, hash: result.hash })
      // Typed in during the save: still editing.
      if (draftRef.current === draft) {
        setDraft(withOpenSheetBlock(result.document, draft))
        setIsEditing(false)
      }
      setSaved(true)
      onSaved?.(result)
      return true
    } catch (err) {
      if (err instanceof TableDocumentConflictError) setConflict(err)
      setSaveError(err instanceof Error ? err.message : 'Failed to save table')
      return false
    } finally {
      setSaving(false)
    }
  }, [base, draft, forgetOutcome, onSaved, path])

  const unsaved = isEditing && hasChanges
  useSaveOnLeaveBlock(unsaved, save, () => (draft ? unsavedTableTextBlock(path.split('/').pop() || path, draft) : ''))

  useTableReadAgainBlock(path, {
    base, unsaved, busy: loading || saving || conflict !== null,
    clash: (other) => { setConflict(other); setSaveError(other.message) },
    take: (read) => {
      setError(null)
      setDocument(read.document)
      setDraft(current => (current ? withOpenSheetBlock(read.document, current) : read.document))
      setBase({ mtime: read.mtime, hash: read.hash })
    },
  })

  /* The same function for the life of the page, always saving what is there now. */
  const saveFirstRef = useRef(async () => true)
  saveFirstRef.current = async () => !unsaved || writtenRef.current === draft || save()
  const saveFirst = useCallback(() => saveFirstRef.current(), [])
  useOpenFileToSaveBlock(path, saveFirst, isEditing)

  const startEditing = () => {
    if (!document) return
    setDraft(cloneDocumentBlock(document))
    setIsEditing(true)
    forgetOutcome()
  }

  const cancelEditing = () => {
    setDraft(document && cloneDocumentBlock(document))
    setIsEditing(false)
    forgetOutcome()
  }

  /** After a conflict: what the other one wrote. */
  const takeLatest = () => {
    if (!conflict) return
    const latest = cloneDocumentBlock(conflict.currentDocument)
    setDocument(latest)
    setDraft(latest)
    setBase({ mtime: conflict.currentMtime, hash: conflict.currentHash })
    setSaveError(null)
    setConflict(null)
    setIsEditing(true)
  }

  return {
    document, draft, isEditing, loading, error, saving, saveError, saved, hasChanges,
    change,
    save,
    /** False: some of what was typed is not in the file. */
    saveFirst,
    startEditing,
    cancelEditing,
    takeLatest: conflict ? takeLatest : undefined,
  }
}

export type TableFileBlock = ReturnType<typeof useTableFileBlock>
