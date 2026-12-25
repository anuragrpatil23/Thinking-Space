import { useCallback, useRef, useState, type MutableRefObject } from 'react'

import { useStateNowBlock } from '@/components/lego_blocks/hooks/shared/useStateNowBlock'
import { useFilePlaceBlock } from '@/components/lego_blocks/hooks/shared/useFilePlaceBlock'

export interface FileVersionBlock { mtime: number; hash: string | null }

/** Writes an open document (a table, a Google file) to its file, and what came of it. One save at a time: closing
 *  the page while Save ran made a second one from the same version, which clashed with the first and was kept as a
 *  draft that said the document could not be saved. */
export function useVersionedSaveBlock<Doc, Saved extends { mtime: number; hash: string }, Clash extends Error>({ path, draftRef, baseRef, isEditingRef, write, clashes, onLanded }: {
  path: string
  /** The copy being edited, as it is now. */
  draftRef: MutableRefObject<Doc | null>
  /** The version of the file it was made from, as it is now: `onLanded` sets the one a save has just made. */
  baseRef: MutableRefObject<FileVersionBlock | null>
  /** Whether it is being edited, as it is now: `onLanded` ends that. */
  isEditingRef: MutableRefObject<boolean>
  write: (path: string, document: Doc, version: FileVersionBlock) => Promise<Saved>
  /** What `write` throws when the file is another version by now. */
  clashes: new (...args: never[]) => Clash
  onLanded: (result: Saved, written: Doc) => void
}) {
  const place = useFilePlaceBlock(path)
  /** The draft the last save wrote: known at once, before the page is drawn with it. */
  const writtenRef = useRef<Doc | null>(null)
  const calls = useRef({ write, clashes, onLanded })
  calls.current = { write, clashes, onLanded }
  const running = useRef<Promise<boolean> | null>(null)

  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [conflict, setConflict, conflictNow] = useStateNowBlock<Clash | null>(null)
  const [saved, setSaved] = useState(false)

  const forgetOutcome = useCallback(() => {
    setSaveError(null)
    setConflict(null)
    setSaved(false)
  }, [setConflict])

  /** What is on the page is not what was saved any more. */
  const typedOn = useCallback(() => setSaved(false), [])

  const clash = useCallback((other: Clash) => {
    setConflict(other)
    setSaveError(other.message)
  }, [setConflict])

  const isSaving = () => running.current !== null
  /** The person has two versions to choose from. */
  const isChoosing = () => conflictNow.current !== null

  const save = useCallback(async (): Promise<boolean> => {
    while (running.current) {
      const isSaved = await running.current
      if (isSaved && writtenRef.current === draftRef.current) return true
    }
    // Save pressed again before the page is drawn without it: there is nothing to save, and someone else's write
    // meanwhile made it a clash over nothing, a choice that Edit then put away with the old text on the page.
    if (!isEditingRef.current) return true
    const version = baseRef.current
    const draft = draftRef.current
    if (!draft || !version) return false
    const land = async (): Promise<boolean> => {
      setSaving(true)
      forgetOutcome()
      try {
        const result = await calls.current.write(place.current, draft, version)
        writtenRef.current = draft
        calls.current.onLanded(result, draft)
        setSaved(true)
        return true
      } catch (err) {
        if (err instanceof calls.current.clashes) clash(err)
        else setSaveError(err instanceof Error ? err.message : 'This could not be saved.')
        return false
      } finally {
        running.current = null
        setSaving(false)
      }
    }
    running.current = land()
    return running.current
  }, [baseRef, clash, draftRef, forgetOutcome, isEditingRef, place])

  return { save, isSaving, isChoosing, writtenRef, saving, saveError, saved, conflict, clash, forgetOutcome, typedOn }
}
