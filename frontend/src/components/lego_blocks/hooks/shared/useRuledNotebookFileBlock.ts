import { useCallback, useEffect, useRef, useState } from 'react'
import { useFileChangedElsewhereBlock } from '@/components/lego_blocks/hooks/shared/useFileChangedElsewhereBlock'
import { useNotebookWritesBlock } from '@/components/lego_blocks/hooks/shared/useNotebookWritesBlock'
import { splitInkFencedBlock } from '@/services/lego_blocks/units/inkFencedBlock'
import type { InkStroke } from '@/services/lego_blocks/units/inkStrokeBlock'
import { readMarkdownDocument } from '@/services/orchestrators/markdownDocumentsOrch'

/* The note a ruled notebook shows, and the ink on it. How both get into the
   file is `useNotebookWritesBlock`. */
export function useRuledNotebookFileBlock(path: string) {
  const [content, setContent] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [createdSeconds, setCreatedSeconds] = useState<number | null>(null)
  const [strokes, setStrokes] = useState<InkStroke[]>([])
  /** The same, at once: the file can be read again between a stroke and the next picture of it. */
  const onPages = useRef<InkStroke[]>([])
  const { setFile, change, saveInk, readNow } = useNotebookWritesBlock(path, setContent)

  const show = useCallback((document: Parameters<typeof setFile>[0]) => {
    setContent(document.content)
    onPages.current = splitInkFencedBlock(document.content).strokes
    setStrokes(onPages.current)
    setFile(document)
  }, [setFile])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    readMarkdownDocument(path, { includeHash: false }).then((document) => {
      if (cancelled) return
      show(document)
      setCreatedSeconds(document.ctime ?? null)
      setLoading(false)
    }).catch((err: unknown) => {
      if (cancelled) return
      setError(err instanceof Error ? err.message : 'Failed to load markdown file.')
      setLoading(false)
    })
    return () => { cancelled = true }
  }, [path, show])

  /* Written elsewhere while it is open: what is there now, with what was drawn here meanwhile. */
  const looks = useRef(0)
  const readAgain = useCallback(() => {
    const look = looks.current += 1
    void readNow().then((document) => {
      if (document && look === looks.current) show(document)
    }).catch(() => undefined)
  }, [readNow, show])
  useFileChangedElsewhereBlock(path, readAgain)
  // The iPhone and iPad hear of no change: there it is read again when the app comes back to the front
  useEffect(() => {
    const back = () => { if (document.visibilityState === 'visible') readAgain() }
    document.addEventListener('visibilitychange', back)
    return () => document.removeEventListener('visibilitychange', back)
  }, [readAgain])
  useEffect(() => () => { looks.current += 1 }, [path])

  /** The same strokes back: nothing is saved. */
  const changeStrokes = useCallback((edit: (strokes: InkStroke[]) => InkStroke[]) => {
    const next = edit(onPages.current)
    if (next === onPages.current) return
    onPages.current = next
    setStrokes(next)
    saveInk(next)
  }, [saveInk])

  return { content, loading, error, createdSeconds, strokes, changeStrokes, change }
}

export type RuledNotebookFileBlock = ReturnType<typeof useRuledNotebookFileBlock>
