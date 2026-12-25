// Another note on New Note: a blank one, or today's. What is typed in the one on screen is saved first.
// See docs/contracts/DURABILITY.md.

import { useState } from 'react'

import type { NoteDestinationBlock } from '@/components/lego_blocks/hooks/shared/useNoteDestinationBlock'
import type { NoteFileBlock } from '@/components/lego_blocks/hooks/shared/useNoteFileBlock'
import type { NoteNoticesBlock } from '@/components/lego_blocks/hooks/shared/useNoteNoticesBlock'
import type { NoteSavingBlock } from '@/components/lego_blocks/hooks/shared/useNoteSavingBlock'
import type { NoteTextBlock } from '@/components/lego_blocks/hooks/shared/useNoteTextBlock'
import { findFreeNoteFilenameBlock } from '@/services/lego_blocks/integrations/freeNoteFilenameBlock'
import { THOUGHTS_FOLDER_BLOCK, bufferHasUnsavedTextBlock, todayFilenameBlock, todaysNotePathBlock } from '@/services/lego_blocks/units/noteComposerBlock'

export function useNoteStartBlock({ text, file, saving, destination, targetPath, notices, setFilename, clearTags }: {
  text: NoteTextBlock
  file: NoteFileBlock
  saving: NoteSavingBlock
  destination: NoteDestinationBlock
  targetPath: string | null
  notices: NoteNoticesBlock
  setFilename: (name: string) => void
  clearTags: () => void
}) {
  const { setError, setMessage } = notices

  /** A blank note: in the same folder, or in `where` for this one note, or with null where notes usually go. The composer opens the note a path already
   *  has, one a day per folder, so this looks for a name nothing has. */
  const [startingNewNote, setStartingNewNote] = useState(false)
  const startNewNote = (where?: string | null) => goToNote(where, folder => findFreeNoteFilenameBlock(folder, todayFilenameBlock()))
  const hasUnsavedText = () => bufferHasUnsavedTextBlock(text.contentRef.current, text.savedRef.current)
  /** False when it could not be saved: then nothing may be cleared. */
  const saveWhatIsTyped = async (): Promise<boolean> => {
    if (!hasUnsavedText()) return true
    await saving.saveRef.current()
    if (text.contentRef.current === text.savedRef.current) return true
    // The save has given its reason. This says what was not done.
    setMessage(null)
    setError(current => current
      ? `${current} — the current note was left open and nothing was cleared.`
      : 'Could not save the current note, so it was left open and nothing was cleared.')
    return false
  }
  const goToNote = async (where: string | null | undefined, nameIn: (folder: string) => Promise<string | null>) => {
    const { folder, go } = destination.forNewNote(where)
    if (!folder) return setError('Pick a destination folder first.')
    if (!await saveWhatIsTyped()) return
    setStartingNewNote(true)
    try {
      let free = await nameIn(folder)
      // Typed while the name was looked for: saved too, and that save may have taken the name.
      while (free && hasUnsavedText()) {
        if (!await saveWhatIsTyped()) return
        free = await nameIn(folder)
      }
      if (!free) {
        setError(`Could not find a free file name in ${folder}.`)
        return
      }
      // Cleared before the path changes: text on screen is carried along to another file.
      text.putContent('')
      text.savedRef.current = ''
      file.letGo()
      clearTags()
      go()
      setFilename(free)
      setError(null)
      // No message: the title bar and the blank page say it.
      setMessage(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start a new note')
    } finally {
      setStartingNewNote(false)
    }
  }

  /** The note is there or not: its file is read as it always is when the page comes to one. */
  const openTodaysNote = async () => {
    if (targetPath === todaysNotePathBlock()) return
    // Where notes usually go stays what it was, unless that is this folder.
    const isUsual = destination.forNewNote(null).folder === THOUGHTS_FOLDER_BLOCK
    await goToNote(isUsual ? null : THOUGHTS_FOLDER_BLOCK, async () => todayFilenameBlock())
  }

  return { startNewNote, openTodaysNote, startingNewNote }
}
