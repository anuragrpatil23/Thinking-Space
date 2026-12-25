// Another folder for New Note. With text on screen the note goes along, by
// `moveNoteOrch`; without, the page opens the note of that folder. Another name for
// a note that is there renames its file. And when the file is renamed or moved from
// elsewhere (the file list), the page goes along.

import { useEffect, useRef, useState } from 'react'

import type { NoteDestinationBlock } from '@/components/lego_blocks/hooks/shared/useNoteDestinationBlock'
import type { NoteFileBlock } from '@/components/lego_blocks/hooks/shared/useNoteFileBlock'
import type { NoteJournalsBlock } from '@/components/lego_blocks/hooks/shared/useNoteJournalsBlock'
import type { NoteNoticesBlock } from '@/components/lego_blocks/hooks/shared/useNoteNoticesBlock'
import type { NoteSavingBlock, NoteToSaveBlock } from '@/components/lego_blocks/hooks/shared/useNoteSavingBlock'
import type { NoteTextBlock } from '@/components/lego_blocks/hooks/shared/useNoteTextBlock'
import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { findFreeNoteFilenameBlock } from '@/services/lego_blocks/integrations/freeNoteFilenameBlock'
import { ensureMarkdownFilenameBlock, rebaseBufferOntoWriteBlock, type NoteKindBlock } from '@/services/lego_blocks/units/noteComposerBlock'
import { normalizeSegmentsBlock } from '@/services/lego_blocks/units/noteDestinationsBlock'
import { onFileMovedBlock } from '@/services/lego_blocks/units/openFilesBlock'
import { remapPathAfterMoveBlock } from '@/services/lego_blocks/units/vaultRelPathBlock'
import { canChangeVaultPathsOrch, moveVaultPathOrch, renameVaultPathOrch } from '@/services/orchestrators/fileSystemOrch'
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

  /** The file itself goes to the folder, when it is this page's own: with it go the words typed in another page that
   *  has it open, that page, and the links to it. A day's note that was there before stays, and what was added goes
   *  as a new one. Null: not done this way. */
  const moveFile = async (folder: string, filename: string): Promise<string | null> => {
    const isOwn = file.createdHereRef.current || !file.foundRef.current.trim()
    if (!isOwn || !canChangeVaultPathsOrch() || !(await saving.saveFirst())) return null
    const { path, version } = file.knownRef.current ?? {}
    if (!path || !version) return null
    const chosen = await findFreeNoteFilenameBlock(folder, filename)
    if (!chosen) throw new Error(`Could not find a free file name in ${folder}.`)
    await getVaultFS().mkdir(folder)
    const moved = await moveVaultPathOrch(path, folder, chosen)
    await saving.readAgain()
    return moved
  }

  const [moving, setMoving] = useState(false)
  const moveNote = async (base: string[], byHand: boolean, kind: Exclude<NoteKindBlock, 'todo'>, filename = note.filename) => {
    if (moving) return
    setMoving(true)
    setError(null)
    setMessage(null)
    try {
      const folder = byHand ? base : destination.under(base)
      const movedTo = await moveFile(folder.join('/'), filename)
      if (movedTo) {
        setBase(base, byHand)
        setMessage(`Moved to ${movedTo}.`)
      } else await saving.alone(async () => {
        const content = contentRef.current
        const moved = await moveNoteOrch({
          content,
          folder: folder.join('/'),
          filename,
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
        // Typing went on meanwhile, so it is joined in.
        const next = rebaseBufferOntoWriteBlock({ submitted: content, onDisk: moved.file.content, current: contentRef.current })
        file.arrive(moved.path, moved.file, next, true)
        if (next === moved.file.content) journals.note.resolve()
        else journals.note.record({ content: next, targetPath: moved.path, createdTarget: true })
        setMessage(`Moved to ${moved.path}.${moved.originNote}`)
      })
      saving.forgetFailures()
      destination.rememberUse(folder)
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

  /** Another name. False: the note keeps the one it had. */
  const renameNote = async (typed: string): Promise<boolean> => {
    if (!typed.trim()) return false
    const name = ensureMarkdownFilenameBlock(typed)
    if (name === note.filename) return true
    // Without text, the page opens the note of that name.
    if (!contentRef.current.trim() || note.kind === 'todo') { setFilename(name); return true }
    setError(null)
    if (!(await saving.saveFirst())) {
      setError('Not renamed: this note could not be saved first.')
      return false
    }
    const path = file.knownRef.current?.path
    if (!path) return false
    if (!canChangeVaultPathsOrch()) {
      await moveNote(destination.base, false, note.kind, name)
      return file.knownRef.current?.path !== path
    }
    try {
      await renameVaultPathOrch(path, name)
      return true
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not rename the note')
      return false
    }
  }

  const followRef = useRef((_from: string, _to: string) => {})
  followRef.current = (from, to) => {
    const aside = file.followAside(path => remapPathAfterMoveBlock(path, from, to))
    if (aside) setFilename(normalizeSegmentsBlock(aside).pop() ?? note.filename)
    // Also while it is still being read: the page stayed at the name that was gone
    const path = file.knownRef.current?.path ?? (note.kind === 'todo' ? null : note.targetPath)
    const next = path && remapPathAfterMoveBlock(path, from, to)
    if (!next || next === path) return
    const folder = normalizeSegmentsBlock(next)
    setFilename(folder.pop() ?? note.filename)
    if (folder.join('/') !== destination.path) setBase(folder, true)
    // Looked for just as it was renamed, it was not there under the old name: what is under the new one is read
    if (file.knownRef.current && !file.knownRef.current.version) file.letGo()
    else file.follow(next)
    saving.forgetFailures()
  }
  useEffect(() => onFileMovedBlock((from, to) => followRef.current(from, to)), [])

  return { moving, applyDestinationPath, selectProject, renameNote }
}
