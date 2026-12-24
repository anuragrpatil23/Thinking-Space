import { useCallback } from 'react'
import { askForNewNoteBlock } from '@/services/lego_blocks/units/newNoteRequestBlock'

/** One touch to a blank note that takes typing: New Note in front, in its one tab, with a new note started. */
export function useNewNoteTabBlock(openPlaceInTab: (route: string) => void): () => void {
  return useCallback(() => {
    askForNewNoteBlock()
    openPlaceInTab('/new-thought')
  }, [openPlaceInTab])
}
