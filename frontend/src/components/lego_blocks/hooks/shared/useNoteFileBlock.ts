// The file behind the text on New Note: which one it is, what it held when it was
// last read or written, and reading it when the destination changes. It never
// writes. See docs/contracts/DURABILITY.md.

import { useCallback, useEffect, useRef, useState } from 'react'

import { useNoteAsideBlock } from '@/components/lego_blocks/hooks/shared/useNoteAsideBlock'
import type { NoteTextBlock } from '@/components/lego_blocks/hooks/shared/useNoteTextBlock'
import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { isCertainlyMissingBlock } from '@/services/lego_blocks/integrations/readIfThereBlock'
import { computeDraftRemainderBlock, mergeDraftBlock, splitNoteFrontmatterBlock } from '@/services/lego_blocks/units/noteComposerBlock'
import { lastWordsAreInBlock } from '@/services/lego_blocks/units/openFilesBlock'
import { getThoughtForEdit } from '@/services/orchestrators/thoughtsOrch'

/** A file as it was read. */
export interface FileOnDiskBlock { content: string; mtime: number; hash: string }

/** The file the text belongs to. `version` is what a save checks against; null when there is no file yet. */
export interface KnownFileBlock { path: string; version: { mtime: number; hash: string } | null }

export type NoteFileBlock = ReturnType<typeof useNoteFileBlock>

export function useNoteFileBlock({ text, targetPath, isTodo, onError }: {
  text: NoteTextBlock
  targetPath: string | null
  isTodo: boolean
  onError: (reason: string | null) => void
}) {
  const { contentRef, putContent, savedRef } = text
  const [known, setKnown] = useState<KnownFileBlock | null>(null)
  const knownRef = useRef(known)
  knownRef.current = known
  const [loading, setLoading] = useState(!isTodo)
  const requestRef = useRef(0)
  /** A destination that could not be read: the load is over, without a note. */
  const failedPathRef = useRef<string | null>(null)

  /** Did this page bring the file into existence? The journal has it too: after a
   *  crash, an empty note we made looks like a stub a person made on purpose. */
  const createdHereRef = useRef(false)
  /** What the file held when the page first came to it. `savedRef` cannot say
   *  that: every save moves it on, and a move would then delete a day's note
   *  that was there before. */
  const foundRef = useRef('')

  /** The text now belongs to `path`, which holds `onDisk`; the editor shows `content`. */
  const hold = useCallback((path: string, onDisk: FileOnDiskBlock | null, content: string) => {
    savedRef.current = onDisk?.content ?? ''
    putContent(content)
    // At once, for a save that comes before the page is drawn again
    knownRef.current = { path, version: onDisk && { mtime: onDisk.mtime, hash: onDisk.hash } }
    setKnown(knownRef.current)
  }, [putContent, savedRef])

  /** Another note comes: from this moment nothing typed belongs to the old file, also before the page is drawn. The
   *  first words of a new note went into the note before it, over all that was there (2026-12-25). */
  const letGo = useCallback(() => {
    knownRef.current = null
    setKnown(null)
    // Read anew also when the page was not drawn with the old one yet: without a file it was never saved
    setLetGoTurn(turn => turn + 1)
  }, [])
  const [letGoTurn, setLetGoTurn] = useState(0)

  /** The same file, at another place. */
  const follow = useCallback((path: string) => {
    if (!knownRef.current) return
    knownRef.current = { ...knownRef.current, path }
    setKnown(knownRef.current)
  }, [])

  /** `hold`, for a file the page comes to anew. */
  const arrive = useCallback((path: string, onDisk: FileOnDiskBlock | null, content: string, createdHere = onDisk === null) => {
    createdHereRef.current = createdHere
    foundRef.current = onDisk?.content ?? ''
    hold(path, onDisk, content)
  }, [hold])

  /** Its file is there no longer: the words on screen are those of a note without one, and the next save makes it. */
  const startAnew = useCallback(() => {
    if (knownRef.current) arrive(knownRef.current.path, null, splitNoteFrontmatterBlock(contentRef.current).body)
  }, [arrive, contentRef])

  const { isTextOf, asideNoteRef, asideTasksRef, tasksWereSent, followAside, deleteAside } = useNoteAsideBlock(text)
  const knownPath = known?.path ?? null
  useEffect(() => {
    if (isTodo) {
      // Only on the way in: with tasks already on screen, another destination leaves them there.
      if (asideNoteRef.current === null) {
        asideNoteRef.current = { content: contentRef.current, saved: savedRef.current, known: knownRef.current }
        putContent(asideTasksRef.current)
        savedRef.current = ''
      }
      setLoading(false)
      setKnown(null)
      return
    }
    const aside = asideNoteRef.current
    if (aside) {
      asideNoteRef.current = null
      asideTasksRef.current = contentRef.current
      putContent(aside.content)
      savedRef.current = aside.saved
      setKnown(aside.known)
      // Its file was never read when the page opened in To Do mode, or was left before the read ended.
      if (aside.known) return
    }
    if (!targetPath) {
      setKnown(null)
      savedRef.current = ''
      return
    }
    if (targetPath === knownPath) return

    // What was typed, asked for when the file is there and not before: reading it can take seconds
    // (iCloud), and typing goes on meanwhile.
    const typed = () => computeDraftRemainderBlock(contentRef.current, savedRef.current)

    requestRef.current += 1
    const request = requestRef.current
    let cancelled = false
    const isOver = () => cancelled || request !== requestRef.current
    failedPathRef.current = null
    setLoading(true)
    onError(null)
    void (async () => {
      try {
        await lastWordsAreInBlock(targetPath)
        if (isOver()) return
        const exists = await getVaultFS().exists(targetPath)
        if (isOver()) return
        const onDisk = exists ? await getThoughtForEdit(targetPath).catch(async (error: unknown) => {
          // Renamed or deleted since the look above: then there is no file
          if (await isCertainlyMissingBlock(getVaultFS(), targetPath)) return null
          throw error
        }) : null
        if (isOver()) return
        arrive(targetPath, onDisk, mergeDraftBlock(onDisk?.content ?? '', typed()))
      } catch (error) {
        if (isOver()) return
        failedPathRef.current = targetPath
        onError(error instanceof Error ? error.message : 'Failed to load destination note')
      } finally {
        if (!isOver()) setLoading(false)
      }
    })()
    return () => { cancelled = true }
  }, [arrive, asideNoteRef, asideTasksRef, contentRef, isTodo, knownPath, letGoTurn, onError, putContent, savedRef, targetPath])

  const isRead = isTodo || (targetPath !== null && targetPath === knownPath)
  return {
    known,
    knownRef,
    loading,
    /** The text on screen is that of the destination. */
    isRead,
    /** A read is running, or is due because the destination changed. */
    awaited: loading || (!isRead && targetPath !== null && targetPath !== failedPathRef.current),
    createdHereRef,
    foundRef,
    hold,
    arrive,
    startAnew,
    letGo,
    isTextOf,
    tasksWereSent,
    follow,
    followAside,
    deleteAside,
  }
}
