import { useCallback, useEffect, useRef } from 'react'

import { useFileChangedElsewhereBlock } from '@/components/lego_blocks/hooks/shared/useFileChangedElsewhereBlock'
import type { NoteFileBlock } from '@/components/lego_blocks/hooks/shared/useNoteFileBlock'
import type { NoteTextBlock } from '@/components/lego_blocks/hooks/shared/useNoteTextBlock'
import { useOpenFileToSaveBlock } from '@/components/lego_blocks/hooks/shared/useOpenFileToSaveBlock'
import { bufferHasUnsavedTextBlock } from '@/services/lego_blocks/units/noteComposerBlock'
import { getThoughtForEdit } from '@/services/orchestrators/thoughtsOrch'

/** What writes the note of New Note, one after the other. Two saves at once made a new note twice, and a save
 *  during a move wrote to the file it was moved from. `saveNow` is one save of the latest render. */
export function useNoteWritesBlock({ text: { contentRef, savedRef }, file, targetPath, isTodo, saveNow }: {
  text: NoteTextBlock
  file: NoteFileBlock
  /** Where the note is, or will be read from. */
  targetPath: string | null
  isTodo: boolean
  saveNow: () => Promise<void>
}) {
  const running = useRef<Promise<unknown> | null>(null)
  /** Runs `work` when nothing else writes the note, and nothing else until it is done. */
  const alone = useCallback(async <T,>(work: () => Promise<T>): Promise<T> => {
    while (running.current) await running.current.catch(() => undefined)
    const run = work()
    running.current = run
    try { return await run } finally { running.current = null }
  }, [])

  const saveNowRef = useRef(saveNow)
  saveNowRef.current = saveNow
  const save = async () => {
    // Of tasks too: a second press while they are being sent finds them gone from the page
    await alone(async () => { if (isTodo || contentRef.current !== savedRef.current) await saveNowRef.current() })
  }
  /** The save of the latest render, for what runs later than its own. */
  const saveRef = useRef(save)
  saveRef.current = save

  /** Before the note goes elsewhere. False: some of what was typed is not in its file. */
  const saveFirst = useCallback(async (): Promise<boolean> => {
    const isUnsaved = () => bufferHasUnsavedTextBlock(contentRef.current, savedRef.current)
    // More than once: typing may go on during a save, and one just after a rename waits for the page to be drawn.
    for (let tries = 0; tries < 3 && isUnsaved(); tries += 1) {
      if (tries > 0) await new Promise<void>((resolve) => { setTimeout(resolve) })
      await saveRef.current()
    }
    return !isUnsaved()
  }, [contentRef, savedRef])
  // Also one that has no file yet: its first save must not end after its folder has another name
  useOpenFileToSaveBlock(isTodo ? null : file.known?.path ?? null, saveFirst)

  /** Another page of this window, or another program, wrote the note: with nothing typed here that is not saved,
   *  the page shows it. Otherwise the next key would go onto the old text, and the two would be joined line by line. */
  const readAgain = useCallback(() => alone(async () => {
    const path = file.knownRef.current?.path
    const isSaved = () => contentRef.current === savedRef.current && file.knownRef.current?.path === path
    if (isTodo || !path || !isSaved()) return
    const onDisk = await getThoughtForEdit(path).catch(() => null) // gone, or half written: the next change reads again
    if (file.knownRef.current?.path !== path) return false // renamed during the read: what was written is under the new name
    if (!onDisk || onDisk.hash === file.knownRef.current?.version?.hash || !isSaved()) return
    if (file.knownRef.current?.version) file.hold(path, onDisk, onDisk.content)
    else file.arrive(path, onDisk, onDisk.content) // there was none when the page looked, and now another page or program made it
  }), [alone, contentRef, file, isTodo, savedRef])
  // From the moment it is asked for: what was written between the read and the first draw never showed
  useFileChangedElsewhereBlock(isTodo ? '' : file.known?.path ?? targetPath ?? '', () => (file.awaited && !file.knownRef.current ? false : readAgain()), { onReturn: true })

  // Back from To Do: the note that waited aside heard of nothing
  const wasAside = useRef(isTodo)
  useEffect(() => {
    if (isTodo) wasAside.current = true
    else if (wasAside.current && file.known) {
      wasAside.current = false
      void readAgain()
    }
  }, [file.known, isTodo, readAgain])

  return { save, saveRef, saveFirst, alone, readAgain }
}
