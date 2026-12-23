import { useCallback, useEffect, useRef } from 'react'

import { joinInkFencedBlock, splitInkFencedBlock } from '@/services/lego_blocks/units/inkFencedBlock'
import type { InkStroke } from '@/services/lego_blocks/units/inkStrokeBlock'
import { tellFailureBlock } from '@/services/lego_blocks/units/debugLogBlock'
import { saveMarkdownDocument } from '@/services/orchestrators/markdownDocumentsOrch'

const INK_PAUSE_MS = 600

interface NotebookFileBlock { content: string; mtime: number; hash: string | null }

/**
 * Every write the ruled notebook makes to its note: the ink, and the sittings.
 * One after another, each applied to the text the last one left, so two of them
 * never take each other for someone else's edit. Ink still waiting is written
 * when the notebook is left.
 */
export function useNotebookWritesBlock(path: string, onContent: (content: string) => void) {
  const file = useRef<NotebookFileBlock | null>(null)
  const ink = useRef<InkStroke[] | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const chain = useRef<Promise<unknown>>(Promise.resolve())

  /** Call with what was read, each time the note is loaded. */
  const setFile = useCallback((next: NotebookFileBlock) => { file.current = next }, [])

  const change = useCallback((edit: (content: string) => string | null): Promise<void> => {
    const work = async () => {
      const now = file.current
      const next = now && edit(now.content)
      if (!now || next === null || next === now.content) return
      const result = await saveMarkdownDocument({
        path, content: next, baseMtime: now.mtime, baseHash: now.hash, baseContent: now.content,
      })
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
      await change(content => joinInkFencedBlock(splitInkFencedBlock(content).body, strokes))
    } catch (error) {
      ink.current ??= strokes
      tellFailureBlock('Your last ink strokes are not saved yet. Draw one more stroke to try again.', error, 'Notebook')
    }
  }, [change])

  const saveInk = useCallback((strokes: InkStroke[]) => {
    ink.current = strokes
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

  return { setFile, change, saveInk }
}
