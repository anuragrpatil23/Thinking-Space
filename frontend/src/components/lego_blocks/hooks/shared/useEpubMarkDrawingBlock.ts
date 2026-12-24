import { useCallback, useEffect, useRef, useState } from 'react'
import type { LiveReadingMarkBlock } from '@/services/orchestrators/readingMarksOrch'
import {
  drawEpubMarksBlock,
  epubDrawEntriesBlock,
  type EpubDrawEntryBlock,
  type EpubMarkViewBlock,
  type EpubOverlayerBlock,
} from '@/components/lego_blocks/units/epubMarkDrawingBlock'
import type { EpubDrawnMarksBlock } from '@/components/lego_blocks/units/epubMarkHitBlock'

/* Keeps what foliate draws in step with the store. foliate is told which CFIs
   carry marks, and asks for the drawing of each whenever it lays a section
   out. */
export function useEpubMarkDrawingBlock(marks: readonly LiveReadingMarkBlock[]) {
  const [view, setView] = useState<EpubMarkViewBlock | null>(null)
  /* cfi -> what is drawn there. Read by foliate's draw events and by taps,
     which arrive outside React's render. */
  const byCfiRef = useRef<Map<string, EpubDrawEntryBlock>>(new Map())
  const drawnRef = useRef<Map<string, string>>(new Map())
  /* cfi -> the boxes it was last drawn over, in its section's coordinates. */
  const drawnRectsRef = useRef<Map<string, { doc: Document; rects: DOMRect[] }>>(new Map())

  /** Answers a new view's questions about the marks. Returns its undo. */
  const bindDrawing = useCallback((target: EpubMarkViewBlock, overlayer: EpubOverlayerBlock): (() => void) => {
    drawnRef.current = new Map()
    drawnRectsRef.current = new Map()

    /* A section's overlay exists only while the section is loaded, so the
       marks are handed over again each time one is created. */
    const handleCreateOverlayBlock = () => {
      /* Boxes drawn in a section that has since been unloaded. */
      for (const [cfi, drawn] of drawnRectsRef.current) {
        if (!drawn.doc.defaultView) drawnRectsRef.current.delete(cfi)
      }
      for (const cfi of byCfiRef.current.keys()) void target.addAnnotation({ value: cfi }).catch(() => undefined)
    }

    const handleDrawBlock = (event: Event) => {
      const { draw, annotation, doc } = (event as CustomEvent<{
        draw: (func: (rects: DOMRectList | DOMRect[], options?: unknown) => SVGElement, options?: unknown) => void
        annotation: { value: string }
        doc?: Document
      }>).detail
      const value = annotation.value
      if (!byCfiRef.current.has(value)) return
      /* Called again by foliate on every reflow, with the new boxes. */
      draw((rectList) => {
        const rects = Array.from(rectList as ArrayLike<DOMRect>)
        if (doc) drawnRectsRef.current.set(value, { doc, rects })
        return drawEpubMarksBlock(byCfiRef.current.get(value), rects, overlayer)
      })
    }

    target.addEventListener('create-overlay', handleCreateOverlayBlock)
    target.addEventListener('draw-annotation', handleDrawBlock)
    setView(target)
    return () => {
      target.removeEventListener('create-overlay', handleCreateOverlayBlock)
      target.removeEventListener('draw-annotation', handleDrawBlock)
      setView((current) => (current === target ? null : current))
    }
  }, [])

  useEffect(() => {
    if (!view) return
    const wanted = epubDrawEntriesBlock(marks)
    byCfiRef.current = wanted
    const drawn = drawnRef.current
    for (const cfi of [...drawn.keys()]) {
      if (wanted.has(cfi)) continue
      drawn.delete(cfi)
      drawnRectsRef.current.delete(cfi)
      void view.deleteAnnotation({ value: cfi }).catch(() => undefined)
    }
    for (const [cfi, entry] of wanted) {
      if (drawn.get(cfi) === entry.signature) continue
      drawn.set(cfi, entry.signature)
      void view.addAnnotation({ value: cfi }).catch(() => undefined)
    }
  }, [marks, view])

  /** The marks as they were last drawn, for a tap or the eraser. */
  const getDrawn = useCallback((): EpubDrawnMarksBlock => ({ entries: byCfiRef.current, rects: drawnRectsRef.current }), [])
  return { bindDrawing, getDrawn }
}
