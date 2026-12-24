import { useEffect, useRef } from 'react'
import { answerNewNoteBlock } from '@/services/lego_blocks/units/newNoteRequestBlock'

/**
 * Starts a new note that takes typing at once: beside the one on screen for the page's own button, in the usual
 * place for the dock's +, and in a folder for the pencil of the iPhone's files.
 */
export function useStartNoteBlock({ isTodo, showNote, startNewNote, takeTyping }: {
  isTodo: boolean
  /** From the to-dos to the note. */
  showNote: () => void
  /** `where`: a folder for this one, null for the usual one, nothing for the one on screen. */
  startNewNote: (where?: string | null) => Promise<void>
  takeTyping: () => void
}): () => void {
  const waiting = useRef<string | null>(null)
  const start = (where?: string | null) => {
    // To Do is one list that is added to: there a new note is the list, ready for the next line. But one asked
    // for in a folder is a note, and starts when the list has been put aside.
    if (isTodo && where) {
      waiting.current = where
      showNote()
      return
    }
    void (isTodo ? Promise.resolve() : startNewNote(where)).then(takeTyping)
  }
  const startRef = useRef(start)
  startRef.current = start
  useEffect(() => {
    const where = waiting.current
    if (isTodo || where === null) return
    waiting.current = null
    startRef.current(where)
  }, [isTodo])
  useEffect(() => answerNewNoteBlock(folder => startRef.current(folder)), [])
  return () => start()
}
