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
  const { setFile, change, saveInk, settled, isWaiting } = useNotebookWritesBlock(path, setContent)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    readMarkdownDocument(path, { includeHash: false }).then((document) => {
      if (cancelled) return
      setContent(document.content)
      setStrokes(splitInkFencedBlock(document.content).strokes)
      setFile(document)
      setCreatedSeconds(document.ctime ?? null)
      setLoading(false)
    }).catch((err: unknown) => {
      if (cancelled) return
      setError(err instanceof Error ? err.message : 'Failed to load markdown file.')
      setLoading(false)
    })
    return () => { cancelled = true }
  }, [path, setFile])

  /* Written elsewhere while it is open: what is there now, with what was drawn here meanwhile. */
  const looks = useRef(0)
  useFileChangedElsewhereBlock(path, () => {
    const look = looks.current += 1
    void settled().then(() => readMarkdownDocument(path, { includeHash: false })).then((document) => {
      // A stroke drawn since is written into the new text by itself, and then this is asked again
      if (look !== looks.current || isWaiting()) return
      setContent(document.content)
      setStrokes(splitInkFencedBlock(document.content).strokes)
      setFile(document)
    }).catch(() => undefined)
  })
  useEffect(() => () => { looks.current += 1 }, [path])

  /** The same strokes back: nothing is saved. */
  const changeStrokes = useCallback((edit: (strokes: InkStroke[]) => InkStroke[]) => {
    setStrokes((before) => {
      const next = edit(before)
      if (next !== before) saveInk(next)
      return next
    })
  }, [saveInk])

  return { content, loading, error, createdSeconds, strokes, changeStrokes, change }
}

export type RuledNotebookFileBlock = ReturnType<typeof useRuledNotebookFileBlock>
