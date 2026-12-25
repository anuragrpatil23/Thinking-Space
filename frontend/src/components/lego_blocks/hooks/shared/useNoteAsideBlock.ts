// The document of New Note that is not on screen: the note while To Do has the editor, the tasks while the note has it.

import { useCallback, useRef } from 'react'

import type { KnownFileBlock } from '@/components/lego_blocks/hooks/shared/useNoteFileBlock'
import type { NoteTextBlock } from '@/components/lego_blocks/hooks/shared/useNoteTextBlock'
import { splitNoteFrontmatterBlock, withoutSentTasksBlock } from '@/services/lego_blocks/units/noteComposerBlock'

export function useNoteAsideBlock({ contentRef, putContent }: NoteTextBlock) {
  // The one editor takes turns with two documents, the note and the to-dos. A
  // toggle must not destroy, so the one that leaves is put aside, whole.
  const asideNoteRef = useRef<{ content: string; saved: string; known: KnownFileBlock | null } | null>(null)
  const asideTasksRef = useRef('')
  /** The file of the note put aside was renamed or moved: null when it is another file. */
  const followAside = useCallback((newPlace: (path: string) => string | null): string | null => {
    const known = asideNoteRef.current?.known
    const path = known && newPlace(known.path)
    if (!path || path === known.path) return null
    asideNoteRef.current!.known = { ...known, path }
    return path
  }, [])
  /** It was deleted: what is not in it stays, for a note anew. */
  const deleteAside = useCallback((isIt: (path: string) => boolean) => {
    const aside = asideNoteRef.current
    if (!aside?.known?.version || !isIt(aside.known.path)) return
    const isSaved = aside.content === aside.saved
    asideNoteRef.current = { content: isSaved ? '' : splitNoteFrontmatterBlock(aside.content).body, saved: '', known: null }
  }, [])

  /** Tasks that are on their list leave the page, or the text put aside when the note has the editor again: the next
   *  time they were added once more. Gives back what is left. */
  const tasksWereSent = useCallback((sent: string[]): string => {
    if (asideNoteRef.current === null) {
      asideTasksRef.current = withoutSentTasksBlock(asideTasksRef.current, sent)
      return asideTasksRef.current
    }
    const left = withoutSentTasksBlock(contentRef.current, sent)
    putContent(left)
    return left
  }, [contentRef, putContent])

  /** `contentRef` has the text of the page as it was drawn, the note's or the tasks', and not already the other's. */
  const isTextOf = useCallback((isTodo: boolean) => (asideNoteRef.current !== null) === isTodo, [])

  return { isTextOf, asideNoteRef, asideTasksRef, tasksWereSent, followAside, deleteAside }
}
