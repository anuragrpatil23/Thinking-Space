// When New Note saves by itself: once typing rests, again after a failure, and on
// the way out. How is `useNoteSavingBlock`. See docs/contracts/DURABILITY.md.

import { useEffect, useRef, type MutableRefObject } from 'react'

import type { NoteTextBlock } from '@/components/lego_blocks/hooks/shared/useNoteTextBlock'
import { useSaveWhenBackBlock } from '@/components/lego_blocks/hooks/shared/useSaveByItselfBlock'
import { saveRetryDelayBlock, shouldFlushOnTeardownBlock } from '@/services/lego_blocks/units/noteComposerBlock'

/** Long enough that a pause in typing does not write, short enough that
 *  stepping away for a moment leaves the note on disk. */
export const AUTO_SAVE_DEBOUNCE_MS_BLOCK = 1200

export function useNoteSaveTimesBlock({ text, isTodo, isDirty, canSave, failures, saveRef }: {
  text: NoteTextBlock
  isTodo: boolean
  /** Never of a list of tasks: adding appends. */
  isDirty: boolean
  canSave: boolean
  /** Saves that failed one after the other. */
  failures: number
  saveRef: MutableRefObject<() => Promise<void>>
}) {
  const { content, contentRef, lastKeyAtRef, savedRef } = text

  useEffect(() => {
    if (!isDirty || !canSave) return
    // Counted from the last key, also from one this page was not drawn for.
    let timer = 0
    const saveWhenQuiet = () => {
      const quietIn = lastKeyAtRef.current + AUTO_SAVE_DEBOUNCE_MS_BLOCK - Date.now()
      if (quietIn > 0) timer = window.setTimeout(saveWhenQuiet, quietIn)
      else void saveRef.current()
    }
    const sinceKey = Date.now() - lastKeyAtRef.current
    timer = window.setTimeout(saveWhenQuiet, sinceKey < AUTO_SAVE_DEBOUNCE_MS_BLOCK ? AUTO_SAVE_DEBOUNCE_MS_BLOCK - sinceKey : AUTO_SAVE_DEBOUNCE_MS_BLOCK)
    return () => window.clearTimeout(timer)
  }, [canSave, isDirty, content, lastKeyAtRef, saveRef])

  // A failed save is tried again, later each time, until the text is on disk.
  // The timer is there only while a failure is (docs/contracts/ENERGY.md).
  useEffect(() => {
    if (!isDirty || !canSave) return
    const delay = saveRetryDelayBlock(failures)
    if (delay === 0) return
    const timer = window.setTimeout(() => { void saveRef.current() }, delay)
    return () => window.clearTimeout(timer)
  }, [canSave, failures, isDirty, saveRef])

  useSaveWhenBackBlock(isDirty && canSave && failures > 0, () => { void saveRef.current() })

  // On the way out. When only the page goes the app still runs, so the write
  // ends; when the window goes nothing waits for it, and the journal has the text.
  const isTodoRef = useRef(isTodo)
  isTodoRef.current = isTodo
  useEffect(() => {
    const flush = () => {
      if (shouldFlushOnTeardownBlock({
        makeThisTodo: isTodoRef.current,
        content: contentRef.current,
        base: savedRef.current,
      })) void saveRef.current()
    }
    window.addEventListener('beforeunload', flush)
    window.addEventListener('pagehide', flush)
    return () => {
      window.removeEventListener('beforeunload', flush)
      window.removeEventListener('pagehide', flush)
      flush()
    }
  }, [contentRef, saveRef, savedRef])
}
