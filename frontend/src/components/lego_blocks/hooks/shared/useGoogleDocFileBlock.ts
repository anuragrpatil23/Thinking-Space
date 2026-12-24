import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useFilePlaceBlock } from '@/components/lego_blocks/hooks/shared/useFilePlaceBlock'
import { useOpenFileToSaveBlock } from '@/components/lego_blocks/hooks/shared/useOpenFileToSaveBlock'
import { useSaveOnLeaveBlock } from '@/components/lego_blocks/hooks/shared/useSaveOnLeaveBlock'
import { normalizeDescriptorBlock } from '@/services/lego_blocks/integrations/googleDocDocumentCodecBlock'
import type { GoogleDocDocumentModelBlock } from '@/services/lego_blocks/units/googleDocDocumentSchemaBlock'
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
  const [document, setDocument] = useState<GoogleDocDocumentModelBlock | null>(null)
  const [draft, setDraft] = useState<GoogleDocDocumentModelBlock | null>(null)
  const place = useFilePlaceBlock(path)
  const draftRef = useRef(draft)
  draftRef.current = draft
  const [baseMtime, setBaseMtime] = useState<number | null>(null)
  const [baseHash, setBaseHash] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [conflict, setConflict] = useState<GoogleDocDocumentConflictError | null>(null)

  const loadDocument = useCallback(async () => {
    setLoading(true)
    setError(null)
    setSaveError(null)
    setConflict(null)
    try {
      const result = await readGoogleDocDocument(path)
      setDocument(result.document)
      setDraft(result.document)
      setBaseMtime(result.mtime)
      setBaseHash(result.hash)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load Google document')
      setDocument(null)
      setDraft(null)
      setBaseMtime(null)
      setBaseHash(null)
    } finally {
      setLoading(false)
    }
  }, [path])

  useEffect(() => {
    setIsEditing(initialMode === 'edit')
    void loadDocument()
  }, [initialMode, loadDocument])

  const hasChanges = useMemo(() => comparableBlock(draft) !== comparableBlock(document), [document, draft])

  const forgetProblem = () => {
    setSaveError(null)
    setConflict(null)
  }

  const describe = (patch: Partial<GoogleDocDescriptorBlock>) => {
    setDraft((current) => current && { ...current, descriptor: normalizeDescriptorBlock({ ...current.descriptor, ...patch }) })
    forgetProblem()
  }

  /** The draft the last save wrote: known at once, before the page is drawn with it. */
  const writtenRef = useRef<typeof draft>(null)
  const save = useCallback(async (): Promise<boolean> => {
    if (!draft || baseMtime === null) return false
    if (draft.isBinaryDocx) {
      setSaveError('This DOCX file is binary. Add Google Doc metadata in a .gdoc file to edit in-app.')
      return false
    }

    setSaving(true)
    setSaveError(null)
    setConflict(null)
    try {
      const result = await saveGoogleDocDocument({
        path: place.current,
        document: {
          ...draft,
          descriptor: normalizeDescriptorBlock(draft.descriptor),
        },
        baseMtime,
        baseHash,
      })
      writtenRef.current = draft
      const refreshed = await readGoogleDocDocument(place.current)
      setDocument(refreshed.document)
      setBaseMtime(refreshed.mtime)
      setBaseHash(refreshed.hash)
      onSaved?.(result)
      // Typed in during the save: still editing.
      if (draftRef.current === draft) {
        setDraft(refreshed.document)
        setIsEditing(false)
      }
      return true
    } catch (err) {
      if (err instanceof GoogleDocDocumentConflictError) {
        setConflict(err)
        setSaveError(err.message)
      } else {
        setSaveError(err instanceof Error ? err.message : 'Failed to save Google document metadata')
      }
      return false
    } finally {
      setSaving(false)
    }
  }, [baseHash, baseMtime, draft, onSaved, place])

  const unsaved = isEditing && hasChanges
  useSaveOnLeaveBlock(() => unsaved && writtenRef.current !== draft, save, () => (
    `The settings of ${path.split('/').pop() || path}, as they were when they could not be saved:\n\n\`\`\`json\n${JSON.stringify(draft?.descriptor, null, 2)}\n\`\`\`\n`
  ))

  const saveFirst = async () => !unsaved || writtenRef.current === draft || save()
  useOpenFileToSaveBlock(path, saveFirst, isEditing)

  /** After a conflict: what the other one wrote. */
  const takeLatest = () => {
    if (!conflict) return
    setDocument(conflict.currentDocument)
    setDraft(conflict.currentDocument)
    setBaseMtime(conflict.currentMtime)
    setBaseHash(conflict.currentHash)
    forgetProblem()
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
      forgetProblem()
    },
    cancelEditing: () => {
      setIsEditing(false)
      setDraft(document)
      forgetProblem()
    },
    takeLatest: conflict ? takeLatest : undefined,
  }
}

export type GoogleDocFileBlock = ReturnType<typeof useGoogleDocFileBlock>
