// Leaves no empty file behind New Note. One letter typed and deleted again has
// already made a file, with nothing in it but what the app wrote itself. What may
// go is decided from the file, by `reapNoteHuskBlock`. See docs/contracts/DURABILITY.md.

import { useEffect, useRef } from 'react'

import type { NoteFileBlock } from '@/components/lego_blocks/hooks/shared/useNoteFileBlock'
import { AUTO_SAVE_DEBOUNCE_MS_BLOCK } from '@/components/lego_blocks/hooks/shared/useNoteSaveTimesBlock'
import type { NoteSavingBlock } from '@/components/lego_blocks/hooks/shared/useNoteSavingBlock'
import type { NoteTextBlock } from '@/components/lego_blocks/hooks/shared/useNoteTextBlock'
import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { reapNoteHuskBlock } from '@/services/lego_blocks/integrations/reapNoteHuskBlock'
import { isNoteEmptyBlock } from '@/services/lego_blocks/units/noteHuskBlock'

/** Comes after `useNoteSavingBlock`: on the way out the text is saved first. */
export function useNoteHuskCleanupBlock({ text, file, saving, targetPath, isTodo, forgetDraft }: {
  text: NoteTextBlock
  file: NoteFileBlock
  saving: NoteSavingBlock
  targetPath: string | null
  isTodo: boolean
  /** Its last entry is the text from before it was deleted; offered back, it would undo that. */
  forgetDraft: () => void
}) {
  const { content, contentRef, savedRef } = text
  const { createdHereRef, hold, known } = file
  const { hasFailed, saveRef, saving: isSaving } = saving

  // The file the destination moves away from.
  const previousRef = useRef<string | null>(null)
  useEffect(() => {
    const previous = previousRef.current
    previousRef.current = targetPath
    if (previous !== targetPath) void reapNoteHuskBlock(previous)
  }, [targetPath])

  // The open one, once typing rests on nothing: the page may stay open, or its
  // window be closed, where nothing can be awaited. Only a file this page made.
  useEffect(() => {
    // A save that failed is not tried again from here: the timer would come back each time.
    if (isTodo || isSaving || hasFailed || !targetPath || !createdHereRef.current) return
    if (!known?.version || known.path !== targetPath || !isNoteEmptyBlock(content)) return
    const timer = window.setTimeout(() => {
      void (async () => {
        // The file still has the words that were deleted, and only a file without any goes.
        if (contentRef.current !== savedRef.current) await saveRef.current()
        if (!isNoteEmptyBlock(contentRef.current)) return
        await reapNoteHuskBlock(targetPath)
        if (await getVaultFS().exists(targetPath).catch(() => true)) return
        if (!isNoteEmptyBlock(contentRef.current)) return
        forgetDraft()
        // A note that was never written: the next key makes the file anew.
        hold(targetPath, null, '')
      })()
    }, AUTO_SAVE_DEBOUNCE_MS_BLOCK)
    return () => window.clearTimeout(timer)
  }, [content, contentRef, createdHereRef, forgetDraft, hasFailed, hold, isSaving, isTodo, known, saveRef, savedRef, targetPath])

  // The page goes. The save before this one has kept anything worth keeping.
  useEffect(() => () => { void reapNoteHuskBlock(previousRef.current) }, [])
}
