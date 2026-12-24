import { useEffect, useRef } from 'react'

import type { NoteFileBlock } from '@/components/lego_blocks/hooks/shared/useNoteFileBlock'
import type { NoteTextBlock } from '@/components/lego_blocks/hooks/shared/useNoteTextBlock'
import { onFileDeletedBlock } from '@/services/lego_blocks/units/openFilesBlock'
import { isSameOrChildPathBlock } from '@/services/lego_blocks/units/vaultRelPathBlock'

/** The note on New Note was deleted in this window: the page goes blank, as a tab with that file closes. It went on
 *  showing the note as saved, and every key after that could not be saved. Words that did not get into the file
 *  first stay, and make a file anew. */
export function useNoteDeletedBlock({ text: { contentRef, savedRef }, file, forgetDraft }: {
  text: NoteTextBlock
  file: NoteFileBlock
  forgetDraft: () => void
}): void {
  const deletedRef = useRef((_path: string) => {})
  deletedRef.current = (deleted) => {
    file.deleteAside(path => isSameOrChildPathBlock(path, deleted))
    const known = file.knownRef.current
    if (!known?.version || !isSameOrChildPathBlock(known.path, deleted)) return
    if (contentRef.current === savedRef.current) {
      forgetDraft()
      file.arrive(known.path, null, '')
    } else file.startAnew()
  }
  useEffect(() => onFileDeletedBlock(path => deletedRef.current(path)), [])
}
