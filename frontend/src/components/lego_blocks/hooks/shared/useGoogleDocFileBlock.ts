import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useOpenFileToSaveBlock } from '@/components/lego_blocks/hooks/shared/useOpenFileToSaveBlock'
import { useSaveOnLeaveBlock } from '@/components/lego_blocks/hooks/shared/useSaveOnLeaveBlock'
import { useVersionedReadAgainBlock } from '@/components/lego_blocks/hooks/shared/useVersionedReadAgainBlock'
import { useVersionedSaveBlock, type FileVersionBlock } from '@/components/lego_blocks/hooks/shared/useVersionedSaveBlock'
import { normalizeDescriptorBlock } from '@/services/lego_blocks/integrations/googleDocDocumentCodecBlock'
import type { GoogleDocDocumentModelBlock } from '@/services/lego_blocks/units/googleDocDocumentSchemaBlock'
import { lastWordsAreInBlock } from '@/services/lego_blocks/units/openFilesBlock'
import {
  GoogleDocDocumentConflictError,
  readGoogleDocDocument,
  saveGoogleDocDocument,
} from '@/services/orchestrators/googleDocDocumentsOrch'

export type GoogleDocDescriptorBlock = GoogleDocDocumentModelBlock['descriptor']

const comparableBlock = (document: GoogleDocDocumentModelBlock | null) => (
  document ? JSON.stringify({ ...document, descriptor: normalizeDescriptorBlock(document.descriptor) }) : ''
)

/* The file that stands for a Google Doc: reading it, the copy being edited,
   and saving that. The document's own words are Google's to keep. */
export function useGoogleDocFileBlock({ path, initialMode, onSaved }: {
  path: string
  initialMode: 'view' | 'edit'
  onSaved?: (result: { output_path: string; revision_path: string | null }) => void
}) {
  const [isEditing, setIsEditing] = useState(initialMode === 'edit')
  /** As it is in the file. */
  const [document, setDocument] = useState<GoogleDocDocumentModelBlock | null>(null)
  /** As it is on the page. */
  const [draft, setDraft] = useState<GoogleDocDocumentModelBlock | null>(null)
  const draftRef = useRef(draft)
  draftRef.current = draft
  const [base, setBase] = useState<FileVersionBlock | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const { save, writtenRef, saving, saveError, conflict, clash, forgetOutcome } = useVersionedSaveBlock({
    path, draftRef, base, clashes: GoogleDocDocumentConflictError,
    write: (at, written: GoogleDocDocumentModelBlock, { mtime, hash }) => saveGoogleDocDocument({ path: at, document: written, baseMtime: mtime, baseHash: hash }),
    onLanded: (result, written) => {
      setDocument(result.document)
      setBase({ mtime: result.mtime, hash: result.hash })
      // Typed in during the save: still editing.
      if (draftRef.current === written) {
        setDraft(result.document)
        setIsEditing(false)
      }
      onSaved?.(result)
    },
  })

  const show = (read: { document: GoogleDocDocumentModelBlock } & FileVersionBlock) => {
    setDocument(read.document)
    setDraft(read.document)
    setBase({ mtime: read.mtime, hash: read.hash })
  }

  const newestLoad = useRef(0)
  const loadDocument = useCallback(async () => {
    const load = ++newestLoad.current
    setLoading(true)
    setError(null)
    forgetOutcome()
    try {
      await lastWordsAreInBlock(path)
      const read = await readGoogleDocDocument(path)
      if (load === newestLoad.current) show(read)
    } catch (err) {
      if (load !== newestLoad.current) return
      setError(err instanceof Error ? err.message : 'Failed to load Google document')
      setDocument(null)
      setDraft(null)
      setBase(null)
    } finally {
      if (load === newestLoad.current) setLoading(false)
    }
  }, [forgetOutcome, path])

  useEffect(() => {
    setIsEditing(initialMode === 'edit')
    void loadDocument()
  }, [initialMode, loadDocument])

  const hasChanges = useMemo(() => comparableBlock(draft) !== comparableBlock(document), [document, draft])

  const describe = (patch: Partial<GoogleDocDescriptorBlock>) => {
    const current = draftRef.current
    if (!current) return
    // At once, for a page that is closed in the same moment
    draftRef.current = { ...current, descriptor: normalizeDescriptorBlock({ ...current.descriptor, ...patch }) }
    setDraft(draftRef.current)
    forgetOutcome()
  }

  const isUnsaved = () => isEditing && draftRef.current !== writtenRef.current && comparableBlock(draftRef.current) !== comparableBlock(document)
  useSaveOnLeaveBlock(isUnsaved, save, () => (
    `The settings of ${path.split('/').pop() || path}, as they were when they could not be saved:\n\n\`\`\`json\n${JSON.stringify(draftRef.current?.descriptor, null, 2)}\n\`\`\`\n`
  ), path)

  useVersionedReadAgainBlock(path, {
    read: readGoogleDocDocument,
    base, unsaved: isEditing && hasChanges, busy: loading || saving || conflict !== null,
    clash: read => clash(new GoogleDocDocumentConflictError('This file changed on disk while you were editing.', {
      currentMtime: read.mtime, currentHash: read.hash, currentDocument: read.document,
    })),
    take: (read) => {
      setError(null)
      show(read)
    },
  })

  const saveFirst = async () => !isUnsaved() || save()
  useOpenFileToSaveBlock(path, saveFirst, isEditing)

  /** After a conflict: what the other one wrote. */
  const takeLatest = () => {
    if (!conflict) return
    show({ document: conflict.currentDocument, mtime: conflict.currentMtime, hash: conflict.currentHash })
    forgetOutcome()
  }

  return {
    /** As it is on the page. */
    shown: isEditing ? draft : document,
    isEditing, loading, error, saving, saveError, hasChanges,
    /** Changes what the file says about the Google Doc. */
    describe,
    save,
    /** False: some of what was changed is not in the file. */
    saveFirst,
    startEditing: () => {
      setIsEditing(true)
      forgetOutcome()
    },
    cancelEditing: () => {
      setIsEditing(false)
      setDraft(document)
      forgetOutcome()
    },
    takeLatest: conflict ? takeLatest : undefined,
  }
}

export type GoogleDocFileBlock = ReturnType<typeof useGoogleDocFileBlock>
