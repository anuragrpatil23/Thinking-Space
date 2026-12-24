import { useCallback, useRef } from 'react'
import type { PdfReadingMarksStateBlock } from '@/components/lego_blocks/hooks/shared/usePdfReadingMarksBlock'
import type { PointBlock } from '@/services/lego_blocks/units/pdfAnnotationGeometryBlock'
import { growPdfInkGroupBlock, startPdfInkGroupBlock, type PdfInkGroupBlock } from '@/services/lego_blocks/units/pdfInkGroupBlock'
import { pdfInkMarkOrch } from '@/services/orchestrators/pdfReadingMarksOrch'

/* The Pencil's strokes as marks: strokes that follow each other closely are one
   word, and one mark. */
export function usePdfHandwritingBlock({ color, width, pageHeightOf, numPages, store }: {
  color: string
  width: number
  pageHeightOf: (page: number) => number
  numPages: number
  store: Pick<PdfReadingMarksStateBlock, 'addMark' | 'updateMark' | 'readMarks'>
}): {
  onCommitInk: (page: number, points: PointBlock[], quote: string) => void
  /** The next stroke begins a new word. */
  endWord: () => void
} {
  const { addMark, updateMark, readMarks } = store
  /* The handwriting the next stroke may still belong to. */
  const inkGroupRef = useRef<{ id: string; group: PdfInkGroupBlock } | null>(null)

  const onCommitInk = useCallback((page: number, points: PointBlock[], quote: string) => {
    const stroke = startPdfInkGroupBlock(page, points, quote, Date.now())
    const markOf = (group: PdfInkGroupBlock) => pdfInkMarkOrch({
      page,
      strokes: group.strokes,
      quote: group.quote,
      color,
      width,
      pageHeight: pageHeightOf(page),
      numPages,
      now: group.at,
    })

    const last = inkGroupRef.current
    const grown = last && growPdfInkGroupBlock(last.group, stroke)
    /* Not onto a word that was undone or deleted meanwhile: the stroke would go with it. */
    if (last && grown && readMarks().some((entry) => entry.id === last.id)) {
      inkGroupRef.current = { id: last.id, group: grown }
      const mark = markOf(grown)
      updateMark(last.id, { strokes: mark.strokes, quote: mark.quote })
      return
    }
    const id = addMark(markOf(stroke))
    inkGroupRef.current = id ? { id, group: stroke } : null
  }, [addMark, color, numPages, pageHeightOf, readMarks, updateMark, width])

  const endWord = useCallback(() => { inkGroupRef.current = null }, [])

  return { onCommitInk, endWord }
}
