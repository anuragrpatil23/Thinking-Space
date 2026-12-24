import { useCallback, useRef } from 'react'

import type { NoteFileBlock } from '@/components/lego_blocks/hooks/shared/useNoteFileBlock'
import type { NoteTextBlock } from '@/components/lego_blocks/hooks/shared/useNoteTextBlock'
import { useOpenFileToSaveBlock } from '@/components/lego_blocks/hooks/shared/useOpenFileToSaveBlock'
import { bufferHasUnsavedTextBlock } from '@/services/lego_blocks/units/noteComposerBlock'

/** What writes the note of New Note, one after the other. Two saves at once made a new note twice, and a save
 *  during a move wrote to the file it was moved from. `saveNow` is one save of the latest render. */
export function useNoteWritesBlock({ text: { contentRef, savedRef }, file, isTodo, saveNow }: {
  text: NoteTextBlock
  file: NoteFileBlock
  isTodo: boolean
  saveNow: () => Promise<void>
}) {
  const running = useRef<Promise<unknown> | null>(null)
  /** Runs `work` when nothing else writes the note, and nothing else until it is done. */
  const alone = useCallback(async <T,>(work: () => Promise<T>): Promise<T> => {
    while (running.current) await running.current.catch(() => undefined)
    const run = work()
    running.current = run
    try { return await run } finally { running.current = null }
  }, [])

  const saveNowRef = useRef(saveNow)
  saveNowRef.current = saveNow
  const save = async () => {
    if (isTodo) return saveNow()
    await alone(async () => { if (contentRef.current !== savedRef.current) await saveNowRef.current() })
  }
  /** The save of the latest render, for what runs later than its own. */
  const saveRef = useRef(save)
  saveRef.current = save

  /** Before the note goes elsewhere. False: some of what was typed is not in its file. */
  const saveFirst = useCallback(async (): Promise<boolean> => {
    const isUnsaved = () => bufferHasUnsavedTextBlock(contentRef.current, savedRef.current)
    if (isUnsaved()) await saveRef.current()
    return !isUnsaved()
  }, [contentRef, savedRef])
  useOpenFileToSaveBlock(!isTodo && file.known?.version ? file.known.path : null, saveFirst)

  return { save, saveRef, saveFirst, alone }
}
