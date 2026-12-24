// Another type for New Note: a thought, a meeting, to-dos. Each has a folder of its own, so the page goes to
// the file of that type.

import { useCallback } from 'react'

import type { NoteDestinationBlock } from '@/components/lego_blocks/hooks/shared/useNoteDestinationBlock'
import type { NoteFileBlock } from '@/components/lego_blocks/hooks/shared/useNoteFileBlock'
import type { NoteNoticesBlock } from '@/components/lego_blocks/hooks/shared/useNoteNoticesBlock'
import type { NoteSavingBlock } from '@/components/lego_blocks/hooks/shared/useNoteSavingBlock'
import {
  NOTE_KIND_PREF_KEY_BLOCK,
  noteKindFolderBlock,
  writeJsonStorageBlock,
  type NoteKindBlock,
} from '@/services/lego_blocks/units/noteComposerBlock'

export function useNoteKindChangeBlock({ kind: current, setKind, file, saving, destination, notices }: {
  kind: NoteKindBlock
  setKind: (kind: NoteKindBlock) => void
  file: NoteFileBlock
  saving: NoteSavingBlock
  destination: NoteDestinationBlock
  notices: NoteNoticesBlock
}) {
  const { setKindFolder } = destination
  const { setError, setMessage } = notices
  const setNoteKind = useCallback((kind: NoteKindBlock) => {
    setKind(kind)
    writeJsonStorageBlock(NOTE_KIND_PREF_KEY_BLOCK, kind)
    const folder = noteKindFolderBlock(kind)
    if (folder) setKindFolder([folder])
    setMessage(null)
  }, [setKind, setKindFolder, setMessage])

  /** Asked for by the person. What is typed belongs to the note on screen, so it is saved there first: also before
   *  To Do, where the note waits aside, and from where another type may be the next. */
  const chooseNoteKind = async (kind: NoteKindBlock) => {
    if (current !== 'todo' && file.known?.version && !(await saving.saveFirst()) && kind !== 'todo') {
      setError('The note could not be saved, so its type was not changed.')
      return
    }
    setNoteKind(kind)
  }

  return { setNoteKind, chooseNoteKind }
}
