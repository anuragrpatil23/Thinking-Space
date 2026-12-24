import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import type { ReaderMarksBlock } from '@/components/lego_blocks/integrations/ReaderMarkBarsBlock'
import { READING_HIGHLIGHT_COLORS_BLOCK } from '@/components/lego_blocks/hooks/shared/useReadingMarkColorBlock'
import { useReaderMarkStyleBlock } from '@/components/lego_blocks/hooks/shared/useReaderChoicesBlock'
import { usePdfReadingMarksBlock, type PdfReadingMarksStateBlock } from '@/components/lego_blocks/hooks/shared/usePdfReadingMarksBlock'
import { captureSelectionBlock, useTextSelectionBlock } from '@/components/lego_blocks/hooks/units/useTextSelectionBlock'
import type PdfPageCanvasBlock from '@/components/lego_blocks/units/PdfPageCanvasBlock'
import {
  pageQuadPointsBlock,
  type PdfPageGeometryBlock,
  type PointBlock,
} from '@/services/lego_blocks/units/pdfAnnotationGeometryBlock'
import { growPdfInkGroupBlock, startPdfInkGroupBlock, type PdfInkGroupBlock } from '@/services/lego_blocks/units/pdfInkGroupBlock'
import {
  resolvePdfMarkColorBlock,
  resolvePdfStrokeThicknessBlock,
  type PdfMarkStyleBlock,
} from '@/services/lego_blocks/units/pdfMarkStyleBlock'
import { erasePdfMarksAtOrch, hitTestPdfMarksOrch, pdfInkMarkOrch, pdfTextMarkOrch } from '@/services/orchestrators/pdfReadingMarksOrch'

const ERASER_RADIUS_CSS_PX_BLOCK = 9
/* A finger is a blunt instrument: this much forgiveness, whatever the zoom. */
const TAP_RADIUS_CSS_PX_BLOCK = 10

type PagePropsBlock = Pick<Parameters<typeof PdfPageCanvasBlock>[0],
  'penTool' | 'onCommitHighlight' | 'onErase' | 'eraserRadius' | 'annotations' | 'inkColor' | 'highlightColor'
  | 'inkThickness' | 'onCommitInk' | 'beforeRender' | 'onTapPage'>

/* Marking a PDF: what the Pencil draws, highlights and rubs out, what is
   highlighted from a selection, and the mark that was tapped. Where marks are
   kept is `usePdfReadingMarksBlock`. */
export function usePdfMarkingBlock({ doc, path, enabled, readable, fileSizeBytes, numPages, viewportRef, pageRefs, geometryOf }: {
  doc: PDFDocumentProxy | null
  path: string
  /** Off for a preview, which keeps no marks. */
  enabled: boolean
  /** The pages are on screen. */
  readable: boolean
  fileSizeBytes: number
  numPages: number
  viewportRef: MutableRefObject<HTMLElement | null>
  pageRefs: MutableRefObject<Map<number, HTMLDivElement>>
  geometryOf: (page: number) => PdfPageGeometryBlock
}): {
  style: PdfMarkStyleBlock
  setStyle: (next: PdfMarkStyleBlock) => void
  canUndo: boolean
  undoLastMark: () => void
  saveState: PdfReadingMarksStateBlock['saveState']
  /** For the bars over the page (ReaderMarkBarsBlock). */
  bars: ReaderMarksBlock
  /** For every page. */
  pageProps: PagePropsBlock
} {
  const [style, setStyle] = useReaderMarkStyleBlock()
  const inkThickness = resolvePdfStrokeThicknessBlock(style.nib)
  const {
    marks, annotations, addMark, updateMark, removeMark, undoLastMark, canUndo, saveState, readMarks, source, beforePageRender,
  } = usePdfReadingMarksBlock({ doc, path, enabled, fileSizeBytes })

  /* The mark whose action bar is open, and where it was tapped. */
  const [activeMark, setActiveMark] = useState<{ id: string; x: number; y: number } | null>(null)
  const closeActiveMark = useCallback(() => setActiveMark(null), [])
  const activeEntry = activeMark ? marks.find((entry) => entry.id === activeMark.id) ?? null : null

  /* The handwriting the next stroke may still belong to. */
  const inkGroupRef = useRef<{ id: string; group: PdfInkGroupBlock } | null>(null)

  const { rect, rects, text, range, clearSelection, holdSelection } = useTextSelectionBlock({
    containerRef: viewportRef,
    enabled: enabled && readable,
  })

  const onCommitInk = useCallback((page: number, points: PointBlock[], quote: string) => {
    const stroke = startPdfInkGroupBlock(page, points, quote, Date.now())
    const markOf = (group: PdfInkGroupBlock) => pdfInkMarkOrch({
      page,
      strokes: group.strokes,
      quote: group.quote,
      color: style.penColorKey,
      width: inkThickness,
      pageHeight: geometryOf(page).naturalHeight,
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
  }, [addMark, geometryOf, inkThickness, numPages, readMarks, style.penColorKey, updateMark])

  /** Marks the words under these screen rects, all on this one page. */
  const highlightOnPage = useCallback((page: number, element: HTMLElement, words: readonly DOMRect[], quote: () => string, color: string) => {
    if (words.length === 0) return
    const geometry = geometryOf(page)
    const quads = pageQuadPointsBlock(words, element.getBoundingClientRect(), geometry)
    addMark(pdfTextMarkOrch({ page, quads, quote: quote(), color, pageHeight: geometry.naturalHeight, numPages }))
  }, [addMark, geometryOf, numPages])

  /* The Pencil's highlighter: rects come from hit-testing the text layer along
     the stroke, so they are already snapped to the line. Only one page can be
     involved, because the stroke happened inside that page's element. */
  const onCommitHighlight = useCallback((page: number, words: DOMRect[], quote: string) => {
    const element = pageRefs.current.get(page)
    if (element) highlightOnPage(page, element, words, () => quote, style.highlightColorKey)
  }, [highlightOnPage, pageRefs, style.highlightColorKey])

  /* The selection as captured when it settled, not the live one: on iOS the
     tap on the bar has already collapsed the live selection by now. Across a
     page break it makes one highlight per page, each with its own page's words,
     rather than a single mark with coordinates that belong to neither. */
  const highlight = useCallback((colorKey: string) => {
    if (colorKey !== style.highlightColorKey) setStyle({ ...style, highlightColorKey: colorKey })
    if (rects.length === 0) return
    for (const [page, element] of pageRefs.current) {
      const box = element.getBoundingClientRect()
      const words = rects.filter((word) => {
        const x = word.left + word.width / 2
        const y = word.top + word.height / 2
        return x >= box.left && x <= box.right && y >= box.top && y <= box.bottom
      })
      highlightOnPage(page, element, words, () => (range && captureSelectionBlock(range, element).text) || text, colorKey)
    }
    clearSelection()
  }, [clearSelection, highlightOnPage, pageRefs, range, rects, setStyle, style, text])

  /* Reads the marks from the store, not from this render: one drag of the
     eraser makes several passes between renders, and a pass working from a
     stale copy would put back the strokes the pass before it removed. */
  const onErase = useCallback((page: number, points: PointBlock[]) => {
    const radius = ERASER_RADIUS_CSS_PX_BLOCK / geometryOf(page).scale
    for (const erasure of erasePdfMarksAtOrch(readMarks(), page, points, radius)) {
      if (erasure.strokes) updateMark(erasure.id, { strokes: erasure.strokes })
      else removeMark(erasure.id)
    }
    /* The next stroke must not join a word that has just been rubbed at. */
    inkGroupRef.current = null
  }, [geometryOf, readMarks, removeMark, updateMark])

  const onTapPage = useCallback((page: number, point: PointBlock, client: PointBlock) => {
    const id = hitTestPdfMarksOrch(annotations, page, point, TAP_RADIUS_CSS_PX_BLOCK / geometryOf(page).scale)
    setActiveMark(id ? { id, x: client.x, y: client.y } : null)
  }, [annotations, geometryOf])

  /* The bar is pinned to the screen, not the page, so it would be left
     pointing at nothing once the page moved under it. Typing a note is the
     exception: the keyboard arriving scrolls the page by itself. */
  useEffect(() => {
    const viewport = viewportRef.current
    if (!activeMark || !viewport) return
    const onScroll = () => {
      if (!(document.activeElement instanceof HTMLTextAreaElement)) setActiveMark(null)
    }
    viewport.addEventListener('scroll', onScroll, { passive: true })
    return () => viewport.removeEventListener('scroll', onScroll)
  }, [activeMark, viewportRef])

  return {
    style,
    setStyle,
    canUndo,
    undoLastMark,
    saveState,
    bars: {
      colors: READING_HIGHLIGHT_COLORS_BLOCK,
      colorKey: style.highlightColorKey,
      selection: rect && { rect, text },
      highlight,
      holdSelection,
      clearSelection,
      activeMark,
      activeEntry,
      source,
      /* A highlight's new colour is also the next highlight's. */
      recolor: (id, colorKey) => {
        updateMark(id, { color: colorKey })
        if (activeEntry?.mark.kind === 'text' && colorKey !== style.highlightColorKey) setStyle({ ...style, highlightColorKey: colorKey })
      },
      updateMark,
      removeMark: (id) => {
        removeMark(id)
        setActiveMark(null)
      },
      closeActiveMark,
    },
    pageProps: {
      penTool: style.penTool,
      inkColor: resolvePdfMarkColorBlock(style.penColorKey).rgb,
      highlightColor: resolvePdfMarkColorBlock(style.highlightColorKey).rgb,
      inkThickness,
      eraserRadius: ERASER_RADIUS_CSS_PX_BLOCK,
      annotations,
      onCommitInk,
      onCommitHighlight,
      onErase,
      beforeRender: enabled ? beforePageRender : undefined,
      onTapPage: enabled ? onTapPage : undefined,
    },
  }
}
