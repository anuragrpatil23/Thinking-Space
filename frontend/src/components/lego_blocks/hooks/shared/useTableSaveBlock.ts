import { useCallback, useRef, useState, type MutableRefObject } from 'react'

import { useFilePlaceBlock } from '@/components/lego_blocks/hooks/shared/useFilePlaceBlock'
import type { TableDocumentBlock as TableDocumentModelBlock } from '@/services/lego_blocks/units/tableDocumentSchemaBlock'
import { saveTableDocument, TableDocumentConflictError } from '@/services/orchestrators/tableDocumentsOrch'

type TableSavedBlock = Awaited<ReturnType<typeof saveTableDocument>>

/** Writes an open table to its file, and what came of it. One save at a time: closing the page while Save ran
 *  made a second one from the same version, which clashed with the first and was kept as a draft that said the
 *  table could not be saved. */
export function useTableSaveBlock({ path, draftRef, base, onLanded }: {
  path: string
  /** The copy being edited, as it is now. */
  draftRef: MutableRefObject<TableDocumentModelBlock | null>
  /** The version of the file it was made from. */
  base: { mtime: number; hash: string | null } | null
  onLanded: (result: TableSavedBlock, written: TableDocumentModelBlock) => void
}) {
  const place = useFilePlaceBlock(path)
  /** With what a save has just made of it: the next one may come before the page is drawn. */
  const baseRef = useRef(base)
  baseRef.current = base
  /** The draft the last save wrote: known at once, before the page is drawn with it. */
  const writtenRef = useRef<TableDocumentModelBlock | null>(null)
  const landedRef = useRef(onLanded)
  landedRef.current = onLanded
  const running = useRef<Promise<boolean> | null>(null)

  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [conflict, setConflict] = useState<TableDocumentConflictError | null>(null)
  const [saved, setSaved] = useState(false)

  const forgetOutcome = useCallback(() => {
    setSaveError(null)
    setConflict(null)
    setSaved(false)
  }, [])

  /** What is on the page is not what was saved any more. */
  const typedOn = useCallback(() => setSaved(false), [])

  const clash = useCallback((other: TableDocumentConflictError) => {
    setConflict(other)
    setSaveError(other.message)
  }, [])

  const save = useCallback(async (): Promise<boolean> => {
    while (running.current) {
      const isSaved = await running.current
      if (isSaved && writtenRef.current === draftRef.current) return true
    }
    const version = baseRef.current
    const draft = draftRef.current
    if (!draft || !version) return false
    const write = async (): Promise<boolean> => {
      setSaving(true)
      forgetOutcome()
      try {
        const result = await saveTableDocument({ path: place.current, document: draft, baseMtime: version.mtime, baseHash: version.hash })
        writtenRef.current = draft
        baseRef.current = { mtime: result.mtime, hash: result.hash }
        landedRef.current(result, draft)
        setSaved(true)
        return true
      } catch (err) {
        if (err instanceof TableDocumentConflictError) clash(err)
        else setSaveError(err instanceof Error ? err.message : 'Failed to save table')
        return false
      } finally {
        running.current = null
        setSaving(false)
      }
    }
    running.current = write()
    return running.current
  }, [clash, draftRef, forgetOutcome, place])

  return { save, writtenRef, saving, saveError, saved, conflict, clash, forgetOutcome, typedOn }
}
