import { useCallback, useEffect, useRef } from 'react'

import { joinInkFencedBlock, mergeInkStrokesBlock, splitInkFencedBlock } from '@/services/lego_blocks/units/inkFencedBlock'
import type { InkStroke } from '@/services/lego_blocks/units/inkStrokeBlock'
import { tellFailureBlock } from '@/services/lego_blocks/units/debugLogBlock'
import { MarkdownDocumentConflictError, saveMarkdownDocument } from '@/services/orchestrators/markdownDocumentsOrch'

const INK_PAUSE_MS = 600

/** Written elsewhere between each look and each write: more often than this is no accident. */
const MOST_TRIES = 3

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
  const shown = useRef(new Set<string>())
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const chain = useRef<Promise<unknown>>(Promise.resolve())

  /** Call with what was read, each time the note is loaded. */
  const setFile = useCallback((next: NotebookFileBlock) => {
    file.current = next
    for (const { id } of splitInkFencedBlock(next.content).strokes) shown.current.add(id)
  }, [])

  const change = useCallback((edit: (content: string, known: string) => string | null): Promise<void> => {
    const work = async () => {
      const known = file.current?.content ?? ''
      let now = file.current
      let next = now && edit(now.content, known)
      let result: { mtime: number; hash: string } | null = null
      for (let tries = 1; !result; tries += 1) {
        if (!now || next === null || (next === now.content && tries === 1)) return
        try {
          result = await saveMarkdownDocument({
            path, content: next, baseMtime: now.mtime, baseHash: now.hash, baseContent: now.content,
          })
        } catch (error) {
          if (!(error instanceof MarkdownDocumentConflictError) || tries === MOST_TRIES) throw error
          now = { content: error.currentContent, mtime: error.currentMtime, hash: error.currentHash }
          next = edit(now.content, known)
        }
      }
      if (next === null) return
      file.current = { content: next, mtime: result.mtime, hash: result.hash }
      onContent(next)
    }
    const turn = chain.current.then(work)
    chain.current = turn.catch(() => undefined)
    return turn
  }, [onContent, path])

  const flushInk = useCallback(async () => {
    clearTimeout(timer.current)
    const strokes = ink.current
    if (!strokes) { await chain.current; return }
    ink.current = null
    try {
      await change((content, known) => {
        const { body, strokes: theirs } = splitInkFencedBlock(content)
        return joinInkFencedBlock(body, mergeInkStrokesBlock({
          known: content === known ? theirs : splitInkFencedBlock(known).strokes, theirs, mine: strokes, shown: shown.current,
        }))
      })
    } catch (error) {
      ink.current ??= strokes
      tellFailureBlock('Your last ink strokes are not saved yet. Draw one more stroke to try again.', error, 'Notebook')
    }
  }, [change])

  const saveInk = useCallback((strokes: InkStroke[]) => {
    ink.current = strokes
    for (const { id } of strokes) shown.current.add(id)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => void flushInk(), INK_PAUSE_MS)
  }, [flushInk])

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
  const isWaiting = useCallback(() => ink.current !== null, [])

  return { setFile, change, saveInk, settled, isWaiting }
}
