import { useEffect, useRef } from 'react'
import { answerNewNoteBlock } from '@/services/lego_blocks/units/newNoteRequestBlock'

/** Starts a new note that takes typing at once, for the page's own button and for one pressed elsewhere (the dock's +). */
export function useStartNoteBlock({ isTodo, startNewNote, takeTyping }: { isTodo: boolean; startNewNote: () => Promise<void>; takeTyping: () => void }): () => void {
  // To Do is one list that is added to: there a new note is the list, ready for the next line.
  const start = () => { void (isTodo ? Promise.resolve() : startNewNote()).then(takeTyping) }
  const startRef = useRef(start)
  startRef.current = start
  useEffect(() => answerNewNoteBlock(() => startRef.current()), [])
  return start
}
