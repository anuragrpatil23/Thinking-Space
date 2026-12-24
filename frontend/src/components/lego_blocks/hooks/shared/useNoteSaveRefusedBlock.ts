// What New Note does about a save that was refused for a reason it can settle itself:
// the name was taken, the file is gone, or something else wrote it. The next save,
// which comes by itself, then lands. See docs/contracts/DURABILITY.md.

import type { NoteDestinationBlock } from '@/components/lego_blocks/hooks/shared/useNoteDestinationBlock'
import type { NoteFileBlock } from '@/components/lego_blocks/hooks/shared/useNoteFileBlock'
import type { NoteNoticesBlock } from '@/components/lego_blocks/hooks/shared/useNoteNoticesBlock'
import type { NoteTextBlock } from '@/components/lego_blocks/hooks/shared/useNoteTextBlock'
import { findFreeNoteFilenameBlock } from '@/services/lego_blocks/integrations/freeNoteFilenameBlock'
import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { keepTextAsDraftBlock } from '@/services/lego_blocks/integrations/keepTextAsDraftBlock'
import { isCertainlyMissingBlock } from '@/services/lego_blocks/integrations/readIfThereBlock'
import { rebaseBufferOntoWriteBlock } from '@/services/lego_blocks/units/noteComposerBlock'
import { unsavedPartOfDraftBlock } from '@/services/lego_blocks/units/noteDraftJournalBlock'
import { ThoughtConflictError } from '@/services/orchestrators/thoughtsOrch'

const FILE_WAS_GONE = 'The file of this note was deleted or moved by something else, so the note is written again here.'
const OTHER_TEXT_KEPT = 'This note was changed elsewhere in the same place. That text is kept as a draft, offered when you open the note again.'

/** Both changed the same place, and what is typed won: the next save writes over the other text. It is kept and
 *  offered, since a revision of it is gone after a few pauses in typing. False: `next` has all of it. */
function keepWhatIsWrittenOverBlock(path: string, onDisk: string, next: string): boolean {
  if (unsavedPartOfDraftBlock(onDisk, next) === null) return false
  keepTextAsDraftBlock(onDisk, path)
  return true
}

/** Something else wrote the file: what is typed goes onto its text, and what of that is lost by it is kept as a draft. */
function joinOntoOtherBlock(path: string, { currentContent, currentMtime, currentHash }: ThoughtConflictError, { saved, typed }: { saved: string; typed: string }) {
  const onDisk = { content: currentContent, mtime: currentMtime, hash: currentHash }
  const next = rebaseBufferOntoWriteBlock({ submitted: saved, onDisk: currentContent, current: typed })
  return { onDisk, next, isOtherKept: keepWhatIsWrittenOverBlock(path, currentContent, next) }
}

export function useNoteSaveRefusedBlock({ note, text: { contentRef, savedRef }, file, destination, setFilename, notices: { setStayingMessage } }: {
  note: { targetPath: string | null; filename: string }
  text: NoteTextBlock
  file: NoteFileBlock
  destination: NoteDestinationBlock
  setFilename: (name: string) => void
  notices: NoteNoticesBlock
}) {
  /** The name was taken while this note was unwritten: by another window, another
   *  device or by hand. Creating it can never succeed. The two are different notes,
   *  so this one takes the next free name, and auto-save writes it there. */
  const takeNextName = async (error: unknown): Promise<boolean> => {
    if (file.knownRef.current?.version || !(error instanceof Error) || !error.message.startsWith('File already exists')) return false
    const taken = note.filename
    const free = await findFreeNoteFilenameBlock(destination.path, taken).catch(() => null)
    if (!free || free === taken) return false
    setFilename(free)
    setStayingMessage(`${taken} was already taken, so this note is ${free}.`)
    return true
  }

  /** Deleted or moved outside this window: saving into it can never succeed either. */
  const writeAnew = async (path: string): Promise<boolean> => {
    if (!file.knownRef.current?.version || !(await isCertainlyMissingBlock(getVaultFS(), path))) return false
    file.startAnew()
    setStayingMessage(FILE_WAS_GONE)
    return true
  }

  /** True: it is no failure, and nothing is to be said of one. */
  return async (error: unknown): Promise<boolean> => {
    const path = note.targetPath
    if (!path) return false
    if (await takeNextName(error) || await writeAnew(path)) return true
    // Something else wrote the file, or only touched it (iCloud does). What
    // is typed goes onto its text; the retry writes the two.
    if (error instanceof ThoughtConflictError) {
      const { onDisk, next, isOtherKept } = joinOntoOtherBlock(path, error, { saved: savedRef.current, typed: contentRef.current })
      if (isOtherKept) setStayingMessage(OTHER_TEXT_KEPT)
      file.hold(path, onDisk, next)
    }
    return false
  }
}
