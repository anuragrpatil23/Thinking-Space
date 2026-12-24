// Another folder for New Note. With text on screen the note goes along, by
// `moveNoteOrch`; without, the page opens the note of that folder.

import { useState } from 'react'

import type { NoteDestinationBlock } from '@/components/lego_blocks/hooks/shared/useNoteDestinationBlock'
import type { NoteFileBlock } from '@/components/lego_blocks/hooks/shared/useNoteFileBlock'
import type { NoteJournalsBlock } from '@/components/lego_blocks/hooks/shared/useNoteJournalsBlock'
import type { NoteNoticesBlock } from '@/components/lego_blocks/hooks/shared/useNoteNoticesBlock'
import type { NoteSavingBlock, NoteToSaveBlock } from '@/components/lego_blocks/hooks/shared/useNoteSavingBlock'
import type { NoteTextBlock } from '@/components/lego_blocks/hooks/shared/useNoteTextBlock'
import type { NoteKindBlock } from '@/services/lego_blocks/units/noteComposerBlock'
import { normalizeSegmentsBlock } from '@/services/lego_blocks/units/noteDestinationsBlock'
import { moveNoteOrch } from '@/services/orchestrators/moveNoteOrch'

export function useNoteMoveBlock({ note, text, file, journals, saving, destination, setBase, setFilename, notices }: {
  note: NoteToSaveBlock
  text: NoteTextBlock
  file: NoteFileBlock
  journals: NoteJournalsBlock
  saving: NoteSavingBlock
  destination: NoteDestinationBlock
  /** Another folder, with no questions asked. */
  setBase: (base: string[], byHand: boolean) => void
  setFilename: (name: string) => void
  notices: NoteNoticesBlock
}) {
  const { contentRef, savedRef } = text
  const { setError, setMessage } = notices

  const [moving, setMoving] = useState(false)
  const moveNote = async (base: string[], byHand: boolean, kind: Exclude<NoteKindBlock, 'todo'>) => {
    if (moving) return
    setMoving(true)
    setError(null)
    setMessage(null)
    try {
      const folder = byHand ? base : destination.under(base)
      const moved = await moveNoteOrch({
        content: contentRef.current,
        folder: folder.join('/'),
        filename: note.filename,
        kind,
        emotions: note.emotions,
        tags: note.tags,
        origin: {
          path: note.targetPath,
          lastWritten: savedRef.current,
          sessionStart: file.foundRef.current,
          createdHere: file.createdHereRef.current,
        },
      })
      setBase(base, byHand)
      setFilename(moved.filename)
      file.arrive(moved.path, moved.file, moved.file.content, true)
      saving.forgetFailures()
      journals.note.resolve()
      destination.rememberUse(folder)
      setMessage(`Moved to ${moved.path}.${moved.originNote}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not move the note')
    } finally {
      setMoving(false)
    }
  }

  /** With text on screen, another folder moves this note; without, it opens the
   *  note of that folder. It never asks: starting a new one is New note's job. */
  const goTo = async (base: string[], byHand: boolean) => {
    if (!(await journals.keepNow())) {
      setError(
        'Could not put this note anywhere safe yet, so nothing was moved or cleared. '
        + 'Your text is still here — check that your folder can be reached.',
      )
      return
    }
    const hasText = contentRef.current.trim().length > 0
    // Tasks are added to a list, so there is no file of theirs to move.
    if (!hasText || note.kind === 'todo' || base.join('/') === destination.base.join('/')) setBase(base, byHand)
    else await moveNote(base, byHand, note.kind)
  }

  const applyDestinationPath = async (path: string) => {
    const base = normalizeSegmentsBlock(path)
    if (base.length > 0) await goTo(base, true)
  }

  const selectProject = (projectKey: string | null) => (
    goTo(destination.projects.find(({ key }) => key === projectKey)?.segments ?? [], false)
  )

  return { moving, applyDestinationPath, selectProject }
}
