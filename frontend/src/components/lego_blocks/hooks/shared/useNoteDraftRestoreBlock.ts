// Puts an unsaved draft back in the composer, one safe step at a time.
// See docs/contracts/DURABILITY.md, "Restoring a draft".
//
// Restore replaces what is in the editor and points it at another file, so two
// other texts are at stake: the one on screen and the one in that file. Each
// step below waits for the render the step before it caused, so that none acts
// on a note the composer is still loading or saving. Any step that cannot keep
// a text calls Restore off; the draft stays on the list.

import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react'

import { useDraftInFrontBlock } from '@/components/lego_blocks/hooks/shared/useDraftInFrontBlock'
import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { findFreeNoteFilenameBlock } from '@/services/lego_blocks/integrations/freeNoteFilenameBlock'
import { bufferHasUnsavedTextBlock, splitNoteContentExactBlock, todayFilenameBlock } from '@/services/lego_blocks/units/noteComposerBlock'
import type { NoteDraftEntryBlock } from '@/services/lego_blocks/units/noteDraftJournalBlock'
import { joinDraftOntoNoteBlock } from '@/services/lego_blocks/units/noteDraftRestoreBlock'
import { isNoteEmptyBlock } from '@/services/lego_blocks/units/noteHuskBlock'
import { getThoughtForEdit } from '@/services/orchestrators/thoughtsOrch'

export interface RestoredNoteBlock {
  content: string
  targetPath: string
  /** The file as it is now; null when there is none. */
  onDisk: { content: string; mtime: number; hash: string } | null
  message: string
}

export interface NoteDraftRestoreOptionsBlock {
  content: string
  contentRef: MutableRefObject<string>
  baseRef: MutableRefObject<string>
  /** A save or a load is running, or one is due because the destination moved. */
  busy: boolean
  canSave: boolean
  saveFailed: boolean
  /** Where a draft that belongs to no file gets a note of its own. A note's own page is offered none. */
  folder?: string
  /** The drafts on offer: the one the app was started for goes in by itself. */
  drafts?: NoteDraftEntryBlock[]
  makeThisTodo: boolean
  /** To the other of the two documents, the note or the to-dos; both are kept. */
  switchTo: (kind: 'thought' | 'todo') => void
  save: () => Promise<void>
  /** Put the note in the editor. Runs in one go, right after the last check. */
  adopt: (entry: NoteDraftEntryBlock, note: RestoredNoteBlock) => void
  /** Put recovered tasks in To Do mode, after the ones that are there. */
  adoptTasks: (entry: NoteDraftEntryBlock) => void
  onStopped: (reason: string) => void
  onDrawing: (message: string) => void
}

const NO_DRAFTS: NoteDraftEntryBlock[] = []

async function freePathBlock(folder: string, name: string): Promise<string> {
  const free = await findFreeNoteFilenameBlock(folder, name)
  if (!free) throw new Error(`no free file name in ${folder}`)
  return folder ? `${folder}/${free}` : free
}

async function noteWithDraftBlock(entry: NoteDraftEntryBlock, folderForNew: string): Promise<RestoredNoteBlock> {
  const message = 'Recovered unsaved note.'
  // Never the note that happens to be open: its file has text of its own.
  const path = entry.targetPath ?? await freePathBlock(folderForNew, todayFilenameBlock())
  if (!(await getVaultFS().exists(path))) {
    return { content: entry.content, targetPath: path, onDisk: null, message }
  }
  const file = await getThoughtForEdit(path)
  const joined = joinDraftOntoNoteBlock(entry.content, file.content)
  if (joined !== null) return { content: joined, targetPath: path, onDisk: file, message }

  const folder = path.split('/').slice(0, -1).join('/')
  const name = path.split('/').pop() ?? ''
  const targetPath = await freePathBlock(folder, name)
  return {
    content: splitNoteContentExactBlock(entry.content).body,
    targetPath,
    onDisk: null,
    message: `${name} has another drawing now, so this note is ${targetPath.split('/').pop()}.`,
  }
}

export function useNoteDraftRestoreBlock(options: NoteDraftRestoreOptionsBlock): (entry: NoteDraftEntryBlock) => void {
  const [pending, setPending] = useState<NoteDraftEntryBlock | null>(null)
  const triedSaveRef = useRef(false)
  const optionsRef = useRef(options)
  optionsRef.current = options
  const { content, contentRef, baseRef, busy, canSave, saveFailed, makeThisTodo } = options

  useEffect(() => {
    if (!pending || busy) return
    const now = optionsRef.current
    const stop = (reason: string) => {
      setPending(null)
      now.onStopped(`${reason} The unsaved note was not restored, and nothing was changed.`)
    }
    const isTasks = pending.kind === 'tasks'
    if (makeThisTodo !== isTasks) { now.switchTo(isTasks ? 'todo' : 'thought'); return }
    // The text of another render is on its way; this runs again when it is here.
    if (content !== contentRef.current) return
    if (isTasks) {
      setPending(null)
      now.adoptTasks(pending)
      return
    }

    if (bufferHasUnsavedTextBlock(content, baseRef.current) && !isNoteEmptyBlock(content)) {
      if (!canSave || (triedSaveRef.current && saveFailed)) {
        stop('What you have typed could not be saved first.')
        return
      }
      triedSaveRef.current = true
      void now.save()
      return
    }

    let cancelled = false
    void noteWithDraftBlock(pending, now.folder ?? '').then(
      (note) => {
        // Typed meanwhile, and not told to the page yet: this runs again with that text.
        if (cancelled || contentRef.current !== content) return
        setPending(null)
        now.adopt(pending, note)
      },
      (error: unknown) => {
        if (cancelled) return
        stop(`Could not read ${pending.targetPath ?? now.folder ?? 'the folder'} (${error instanceof Error ? error.message : 'unknown error'}).`)
      },
    )
    // Typing, or anything else that moves the note, ends this attempt and the
    // effect starts over with the new text.
    return () => { cancelled = true }
  }, [baseRef, busy, canSave, content, contentRef, makeThisTodo, pending, saveFailed])

  const restore = useCallback((entry: NoteDraftEntryBlock) => {
    if (entry.kind === 'excalidraw-delta') {
      // Strokes, not text: only the drawing itself can take them back.
      optionsRef.current.onDrawing(`These are strokes for a drawing. Open ${entry.targetPath} to restore them.`)
      return
    }
    triedSaveRef.current = false
    setPending(entry)
  }, [])
  useDraftInFrontBlock(options.drafts ?? NO_DRAFTS, restore)
  return restore
}
