// The second copy of what is typed on New Note, until it is in a file: one
// journal for the note, one for the to-dos. See docs/contracts/DURABILITY.md.

import { useEffect, useRef } from 'react'

import { useNoteDraftJournalBlock } from '@/components/lego_blocks/hooks/shared/useNoteDraftJournalBlock'
import type { NoteFileBlock } from '@/components/lego_blocks/hooks/shared/useNoteFileBlock'
import type { NoteTextBlock } from '@/components/lego_blocks/hooks/shared/useNoteTextBlock'
import { bufferHasUnsavedTextBlock } from '@/services/lego_blocks/units/noteComposerBlock'

export type NoteJournalsBlock = ReturnType<typeof useNoteJournalsBlock>

/** Comes after `useNoteFileBlock`: changing between the note and the to-dos swaps
 *  the text there, and the journal must see it swapped. */
export function useNoteJournalsBlock({ text, file, targetPath, isTodo }: {
  text: NoteTextBlock
  file: NoteFileBlock
  targetPath: string | null
  isTodo: boolean
}) {
  const { content, contentRef, onKeyRef, savedRef, textNow } = text
  const note = useNoteDraftJournalBlock()
  const tasks = useNoteDraftJournalBlock('tasks')
  /** The list of tasks as it was last added. Adding appends, so the same list is never sent twice, nor kept as unsaved. */
  const addedTasksRef = useRef<string | null>(null)

  const active = isTodo ? tasks : note
  const record = (typed: string) => {
    active.record({ content: typed, targetPath, createdTarget: file.createdHereRef.current })
  }

  const keep = () => {
    const typed = textNow()
    // Between a note and its to-dos this render still has the other one's text.
    if (typed !== contentRef.current || !bufferHasUnsavedTextBlock(typed, savedRef.current)) return
    if (isTodo && typed === addedTasksRef.current) return
    record(typed)
  }
  // From the key itself, because a key draws nothing; and when the text or its place changed otherwise.
  onKeyRef.current = keep
  const keepRef = useRef(keep)
  keepRef.current = keep
  useEffect(() => { keepRef.current() }, [content, isTodo, targetPath])

  /** Every path that clears or replaces the text asks this first. It wants a copy,
   *  not a save. False only when both copies failed, and the text on screen is the
   *  only one: then the step is called off, never the text. */
  const keepNow = async (): Promise<boolean> => {
    if (!bufferHasUnsavedTextBlock(contentRef.current, savedRef.current)) return true
    record(contentRef.current)
    const onDevice = active.flushHotSync()
    const inVault = await active.flushDurable()
    return onDevice || inVault
  }

  return { note, tasks, addedTasksRef, keepNow }
}
