import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useOpenFileToSaveBlock } from '@/components/lego_blocks/hooks/shared/useOpenFileToSaveBlock'
import { useSaveOnLeaveBlock } from '@/components/lego_blocks/hooks/shared/useSaveOnLeaveBlock'
import { useStateNowBlock } from '@/components/lego_blocks/hooks/shared/useStateNowBlock'
import { useVersionedReadAgainBlock } from '@/components/lego_blocks/hooks/shared/useVersionedReadAgainBlock'
import { useVersionedSaveBlock, type FileVersionBlock } from '@/components/lego_blocks/hooks/shared/useVersionedSaveBlock'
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
  const [isEditing, setIsEditing, isEditingNow] = useStateNowBlock(initialMode === 'edit')
  /** As it is in the file. */
  const [document, setDocument, documentNow] = useStateNowBlock<TableDocumentModelBlock | null>(null)
  /** As it is on the page. */
  const [draft, setDraft, draftRef] = useStateNowBlock<TableDocumentModelBlock | null>(null)
  const [, setBase, baseRef] = useStateNowBlock<FileVersionBlock | null>(null)
  const [loading, setLoading, loadingNow] = useStateNowBlock(true)
  const [error, setError] = useState<string | null>(null)
  const { save, isSaving, isChoosing, writtenRef, saving, saveError, saved, conflict, clash, forgetOutcome, typedOn } = useVersionedSaveBlock({
    path, draftRef, baseRef, isEditingRef: isEditingNow, clashes: TableDocumentConflictError,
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
  }, [forgetOutcome, path, setBase, setDocument, setDraft, setLoading])

  useEffect(() => {
    setIsEditing(initialMode === 'edit')
    void load()
  }, [initialMode, load, setIsEditing])

  const hasChanges = useMemo(() => !!draft && !!document && !sameTableBlock(draft, document), [draft, document])

  const change = useCallback((updater: (current: TableDocumentModelBlock) => TableDocumentModelBlock) => {
    if (!draftRef.current) return
    setDraft(updater(draftRef.current))
    // Also when a save has just ended the editing and the page is not drawn yet: this change is not saved
    setIsEditing(true)
    typedOn()
  }, [draftRef, setDraft, setIsEditing, typedOn])

  /** Of this very moment: a page may be closed, or its file read again, before it is drawn. */
  const isUnsaved = () => {
    const [typed, inFile] = [draftRef.current, documentNow.current]
    return isEditingNow.current && !!inFile && !!typed && typed !== writtenRef.current && !sameTableBlock(typed, inFile)
  }
  useSaveOnLeaveBlock(isUnsaved, save, () => (draftRef.current ? unsavedTableTextBlock(path.split('/').pop() || path, draftRef.current) : ''), path)

  useVersionedReadAgainBlock(path, {
    read: readTableDocument,
    now: () => ({ base: baseRef.current, unsaved: isUnsaved(), busy: loadingNow.current || isSaving(), choosing: isChoosing() }),
    clash: read => clash(new TableDocumentConflictError('This table changed on disk while you were editing.', {
      currentMtime: read.mtime, currentHash: read.hash, currentDocument: read.document,
    })),
    take: (read) => {
      setError(null)
      setDocument(read.document)
      setDraft(draftRef.current ? withOpenSheetBlock(read.document, draftRef.current) : read.document)
      setBase({ mtime: read.mtime, hash: read.hash })
    },
  })

  /* The same function for the life of the page, always saving what is there now. */
  const saveFirstRef = useRef(async () => true)
  saveFirstRef.current = async () => !isUnsaved() || save()
  const saveFirst = useCallback(() => saveFirstRef.current(), [])
  useOpenFileToSaveBlock(path, saveFirst, isEditing)

  const startEditing = () => {
    // As it is now: the text last drawn may be older than the file, and would be saved over it
    if (!documentNow.current || isEditingNow.current) return
    setDraft(cloneDocumentBlock(documentNow.current))
    setIsEditing(true)
    forgetOutcome()
  }

  const cancelEditing = () => {
    setDraft(documentNow.current && cloneDocumentBlock(documentNow.current))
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
