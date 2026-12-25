import { useCallback, useEffect, useRef } from 'react'

import { useOpenFileToSaveBlock } from '@/components/lego_blocks/hooks/shared/useOpenFileToSaveBlock'
import { joinInkFencedBlock, mergeInkStrokesBlock, splitInkFencedBlock } from '@/services/lego_blocks/units/inkFencedBlock'
import type { InkStroke } from '@/services/lego_blocks/units/inkStrokeBlock'
import { tellFailureBlock } from '@/services/lego_blocks/units/debugLogBlock'
import { onFileMovedBlock } from '@/services/lego_blocks/units/openFilesBlock'
import { remapPathAfterMoveBlock } from '@/services/lego_blocks/units/vaultRelPathBlock'
import { MarkdownDocumentConflictError, readMarkdownDocument, saveMarkdownDocument } from '@/services/orchestrators/markdownDocumentsOrch'

const INK_PAUSE_MS = 600

/** Written elsewhere, or renamed, between each look and each write: more often than this is no accident. */
const MOST_TRIES = 10

interface NotebookFileBlock { content: string; mtime: number; hash: string | null }

/**
 * Every write the ruled notebook makes to its note: the ink, and the sittings.
 * One after another, each applied to the text the last one left, so two of them
 * never take each other for someone else's edit. A note that something else did
 * edit is changed as it is now. Ink still waiting is written when the notebook
 * is left.
 */
export function useNotebookWritesBlock(path: string, onContent: (content: string) => void) {
  const file = useRef<NotebookFileBlock | null>(null)
  const ink = useRef<InkStroke[] | null>(null)
  const onPages = useRef<string[]>([])
  const rubbedOut = useRef(new Set<string>())
  /** Goes up with each stroke and each write: what was read before the last of them is old. */
  const turns = useRef(0)
  /** Every stroke the file has had, as far as this window saw. */
  const stored = useRef(new Set<string>())
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const chain = useRef<Promise<unknown>>(Promise.resolve())
  /** Where the note is now: another window can rename it while a stroke still waits here. */
  const place = useRef(path)

  /** Call with what was read, each time the note is loaded. */
  const setFile = useCallback((next: NotebookFileBlock) => {
    file.current = next
    onPages.current = splitInkFencedBlock(next.content).strokes.map(({ id }) => id)
    for (const id of onPages.current) stored.current.add(id)
  }, [])

  const change = useCallback((edit: (content: string) => string | null): Promise<void> => {
    const work = async () => {
      let now = file.current
      let next = now && edit(now.content)
      let result: { mtime: number; hash: string } | null = null
      for (let tries = 1; !result; tries += 1) {
        if (!now || next === null || (next === now.content && tries === 1)) return
        const at = place.current
        try {
          result = await saveMarkdownDocument({
            path: at, content: next, baseMtime: now.mtime, baseHash: now.hash, baseContent: now.content,
          })
        } catch (error) {
          if (tries === MOST_TRIES) throw error
          // Renamed during the write: the same again, where it is now
          if (at !== place.current) continue
          if (!(error instanceof MarkdownDocumentConflictError)) throw error
          now = { content: error.currentContent, mtime: error.currentMtime, hash: error.currentHash }
          next = edit(now.content)
        }
      }
      if (next === null) return
      file.current = { content: next, mtime: result.mtime, hash: result.hash }
      onContent(next)
    }
    turns.current += 1
    const turn = chain.current.then(work).finally(() => { turns.current += 1 })
    chain.current = turn.catch(() => undefined)
    return turn
  }, [onContent])

  const flushInk = useCallback(async () => {
    clearTimeout(timer.current)
    const strokes = ink.current
    if (!strokes) { await chain.current; return }
    ink.current = null
    try {
      let written: InkStroke[] = []
      await change((content) => {
        const { body, strokes: theirs } = splitInkFencedBlock(content)
        written = mergeInkStrokesBlock({ stored: stored.current, theirs, mine: strokes, rubbedOut: rubbedOut.current })
        return joinInkFencedBlock(body, written)
      })
      for (const { id } of written) stored.current.add(id)
    } catch (error) {
      ink.current ??= strokes
      tellFailureBlock('Your last ink strokes are not saved yet. Draw one more stroke to try again.', error, 'Notebook')
    }
  }, [change])

  const saveInk = useCallback((strokes: InkStroke[]) => {
    ink.current = strokes
    turns.current += 1
    const now = new Set(strokes.map(({ id }) => id))
    for (const id of onPages.current) if (!now.has(id)) rubbedOut.current.add(id)
    onPages.current = [...now]
    clearTimeout(timer.current)
    timer.current = setTimeout(() => void flushInk(), INK_PAUSE_MS)
  }, [flushInk])

  // Before what follows, whose end writes to the place this one knows
  useEffect(() => {
    place.current = path
    const stop = onFileMovedBlock((from, to) => {
      place.current = remapPathAfterMoveBlock(place.current, from, to)
      if (ink.current) void flushInk()
    })
    // Not before the last of it is written
    return () => { void flushInk().finally(stop) }
  }, [flushInk, path])

  useEffect(() => {
    const leave = () => { void flushInk() }
    const hide = () => { if (document.visibilityState === 'hidden') leave() }
    window.addEventListener('pagehide', leave)
    document.addEventListener('visibilitychange', hide)
    const api = (window as unknown as {
      electronAPI?: { onFlushBeforeQuit?: (handler: (done: () => void) => void) => () => void }
    }).electronAPI
    const offQuit = api?.onFlushBeforeQuit?.(done => { void flushInk().finally(done) })
    return () => {
      offQuit?.()
      window.removeEventListener('pagehide', leave)
      document.removeEventListener('visibilitychange', hide)
      leave()
    }
  }, [flushInk])

  /** After all that is still to be written. */
  const settled = useCallback(async () => { await flushInk(); await chain.current }, [flushInk])
  useOpenFileToSaveBlock(path, async () => { await settled(); return ink.current === null })
  /** What is in the file, or null when a stroke or a write came in between: that one is newer. */
  const readNow = useCallback(async () => {
    await settled()
    const turn = turns.current
    if (ink.current) return null
    const document = await readMarkdownDocument(place.current, { includeHash: false, anew: true })
    return turn === turns.current ? document : null
  }, [settled])

  return { setFile, change, saveInk, readNow }
}
