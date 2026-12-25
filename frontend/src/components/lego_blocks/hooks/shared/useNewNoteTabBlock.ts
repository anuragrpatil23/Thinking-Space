import { useCallback } from 'react'
import { askForNewNoteBlock, type AskedNoteBlock } from '@/services/lego_blocks/units/newNoteRequestBlock'

/** One touch to a blank note that takes typing: New Note in front, in its one tab, with a new note started, or with the one asked for. */
export function useNewNoteTabBlock(openPlaceInTab: (route: string) => void, asked: AskedNoteBlock = null): () => void {
  return useCallback(() => {
    askForNewNoteBlock(asked)
    openPlaceInTab('/new-thought')
  }, [asked, openPlaceInTab])
}
