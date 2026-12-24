import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useOpenFileToSaveBlock } from '@/components/lego_blocks/hooks/shared/useOpenFileToSaveBlock'
import { useSaveOnLeaveBlock } from '@/components/lego_blocks/hooks/shared/useSaveOnLeaveBlock'
import { useVersionedReadAgainBlock } from '@/components/lego_blocks/hooks/shared/useVersionedReadAgainBlock'
import { useVersionedSaveBlock } from '@/components/lego_blocks/hooks/shared/useVersionedSaveBlock'
import type { TableDocumentBlock as TableDocumentModelBlock } from '@/services/lego_blocks/units/tableDocumentSchemaBlock'
import { cloneDocumentBlock, sameTableBlock, unsavedTableTextBlock, withOpenSheetBlock } from '@/services/lego_blocks/units/tableDocumentEditBlock'
import { lastWordsAreInBlock } from '@/services/lego_blocks/units/openFilesBlock'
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
  const [base, setBase] = useState<{ mtime: number; hash: string | null } | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const { save, writtenRef, saving, saveError, saved, conflict, clash, forgetOutcome, typedOn } = useVersionedSaveBlock({
    path, draftRef, base, clashes: TableDocumentConflictError,
    write: (at, written: TableDocumentModelBlock, { mtime, hash }) => saveTableDocument({ path: at, document: written, baseMtime: mtime, baseHash: hash }),
    onLanded: (result, written) => {
      setDocument(result.document)
      setBase({ mtime: result.mtime, hash: result.hash })
      // Typed in during the save: still editing.
      if (draftRef.current === written) {
        setDraft(withOpenSheetBlock(result.document, written))
        setIsEditing(false)
      }
      onSaved?.(result)
    },
  })

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    forgetOutcome()
    try {
      await lastWordsAreInBlock(path)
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
    if (!draftRef.current) return
    // At once, for a page that is closed in the same moment
    draftRef.current = updater(draftRef.current)
    setDraft(draftRef.current)
    typedOn()
  }, [typedOn])

  const unsaved = isEditing && hasChanges
  /** The same, of this very moment. */
  const isUnsaved = () => isEditing && !!document && !!draftRef.current && draftRef.current !== writtenRef.current && !sameTableBlock(draftRef.current, document)
  useSaveOnLeaveBlock(isUnsaved, save, () => (draftRef.current ? unsavedTableTextBlock(path.split('/').pop() || path, draftRef.current) : ''), path)

  useVersionedReadAgainBlock(path, {
    read: readTableDocument,
    base, unsaved, busy: loading || saving || conflict !== null,
    clash: read => clash(new TableDocumentConflictError('This table changed on disk while you were editing.', {
      currentMtime: read.mtime, currentHash: read.hash, currentDocument: read.document,
    })),
    take: (read) => {
      setError(null)
      setDocument(read.document)
      setDraft(current => (current ? withOpenSheetBlock(read.document, current) : read.document))
      setBase({ mtime: read.mtime, hash: read.hash })
    },
  })

  /* The same function for the life of the page, always saving what is there now. */
  const saveFirstRef = useRef(async () => true)
  saveFirstRef.current = async () => !isUnsaved() || save()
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
    forgetOutcome()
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
