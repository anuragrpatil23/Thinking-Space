import { useCallback, useRef, useState } from 'react'
import {
  READING_HIGHLIGHT_COLORS_BLOCK,
  useReadingMarkColorBlock,
} from '@/components/lego_blocks/hooks/shared/useReadingMarkColorBlock'
import { useEpubMarkDrawingBlock } from '@/components/lego_blocks/hooks/shared/useEpubMarkDrawingBlock'
import { useEpubMarkSessionBlock } from '@/components/lego_blocks/hooks/shared/useEpubMarkSessionBlock'
import { useEpubSelectionBlock } from '@/components/lego_blocks/hooks/shared/useEpubSelectionBlock'
import {
  epubRangeRectInWindowBlock,
  type EpubMarkViewBlock,
  type EpubOverlayerBlock,
} from '@/components/lego_blocks/units/epubMarkDrawingBlock'
import { epubMarkAtPointBlock, eraseEpubMarksBlock } from '@/components/lego_blocks/units/epubMarkHitBlock'
import { epubTextMarkBlock, type EpubPlaceBlock } from '@/components/lego_blocks/units/epubMarkWriterBlock'
import { createEpubPenBlock } from '@/components/lego_blocks/units/epubPenBlock'
import type { PdfMarkStyleBlock } from '@/services/lego_blocks/units/pdfMarkStyleBlock'

/* Highlights and Pencil ink in an EPUB, on the same store and bars as every
   other reader. The book renders inside foliate's iframes, so each job has its
   own piece, and this hook puts them together:

   - the store of the book's marks and Undo: useEpubMarkSessionBlock
   - drawing, through foliate's overlayer: useEpubMarkDrawingBlock
   - the selected words, heard in the iframe: useEpubSelectionBlock
   - the Pencil, heard there too: epubPenBlock, which stores through
     epubMarkWriterBlock
   - what is under a tap or the eraser: epubMarkHitBlock

   A mark is re-addressed by CFI only. Re-finding by quote when a CFI no longer
   resolves (a re-published edition) is not done yet; such a mark is not drawn
   and stays in the store. Ink on words is kept as drawn; redrawing it as a
   decoration after a reflow (HIGHLIGHTS.md, "Ink") is not done yet either. */

/* How long after a tap foliate's own report of the same tap is ignored. */
const OWN_TAP_MS_BLOCK = 400

export function useEpubReadingMarksBlock(params: {
  path: string
  /** False for a book assembled in memory: its CFIs do not outlive a rebuild. */
  enabled: boolean
  /** Where the reader is now, recorded on a new mark. */
  getPlace: () => EpubPlaceBlock
  /** What the Pencil does now, and in which colour and nib. */
  getPenStyle: () => PdfMarkStyleBlock
}) {
  const { path, enabled, getPlace, getPenStyle } = params
  const [activeMark, setActiveMark] = useState<{ id: string; x: number; y: number } | null>(null)
  const { colorKey, rememberColor } = useReadingMarkColorBlock()
  const { session, getSession, marks, mint, openBook, updateMark, undoLast, canUndo } = useEpubMarkSessionBlock(path, enabled)
  const { bindDrawing, getDrawn } = useEpubMarkDrawingBlock(marks)
  const {
    selection, listenForSelection, stopSelection, hideSelection, clearSelection, holdSelection, dismissSelection,
  } = useEpubSelectionBlock()

  const ownTapAtRef = useRef(0)
  const getPlaceRef = useRef(getPlace)
  getPlaceRef.current = getPlace
  const getPenStyleRef = useRef(getPenStyle)
  getPenStyleRef.current = getPenStyle

  const closeActiveMark = useCallback(() => setActiveMark(null), [])
  const openMark = useCallback((id: string, x: number, y: number) => {
    hideSelection()
    setActiveMark({ id, x, y })
  }, [hideSelection])

  /** Called when the foliate view is created. Returns its undo. */
  const bindView = useCallback((target: EpubMarkViewBlock, overlayer: EpubOverlayerBlock): (() => void) => {
    if (!enabled) return () => {}
    /* As for the pen: a section's listeners go quiet, they are not removed. */
    let bound = true
    const pen = createEpubPenBlock({
      view: target,
      desk: { session: getSession, mint, place: () => getPlaceRef.current(), penStyle: () => getPenStyleRef.current() },
      eraseAt: (doc, points) => {
        const current = getSession()
        if (current) eraseEpubMarksBlock(current, getDrawn(), doc, points)
      },
      onDown: () => { hideSelection(); closeActiveMark() },
    })

    const handleLoadBlock = (event: Event) => {
      const { doc, index } = (event as CustomEvent<{ doc: Document; index: number }>).detail
      listenForSelection(doc, index, { view: target, isPenDown: pen.isDown, onSelect: closeActiveMark })
      pen.listen(doc, index)
      /* Taps on marks, ahead of foliate's own click handler (epubMarkHitBlock
         says why it is not asked). */
      doc.addEventListener('click', (click) => {
        if (!bound) return
        ownTapAtRef.current = performance.now()
        /* A pen always writes: the click after a stroke would open the colours of what was just drawn. */
        if ((click as PointerEvent).pointerType === 'pen') return
        const id = epubMarkAtPointBlock(getDrawn(), doc, { x: click.clientX, y: click.clientY })
        if (!id) return
        const frame = doc.defaultView?.frameElement?.getBoundingClientRect()
        openMark(id, (frame?.left ?? 0) + click.clientX, (frame?.top ?? 0) + click.clientY - 8)
      }, true)
    }

    const handleShowBlock = (event: Event) => {
      /* A tap is already handled by this hook's own hit-test; only a call to
         foliate's showAnnotation gets here on its own. */
      if (performance.now() - ownTapAtRef.current < OWN_TAP_MS_BLOCK) return
      const { value, range } = (event as CustomEvent<{ value: string; range: Range }>).detail
      const entry = getDrawn().entries.get(value)
      const rect = epubRangeRectInWindowBlock(range)
      const id = entry?.text?.id ?? entry?.inks[0]?.id
      if (id && rect) openMark(id, rect.left + rect.width / 2, rect.top)
    }

    target.addEventListener('load', handleLoadBlock)
    target.addEventListener('show-annotation', handleShowBlock)
    const unbindDrawing = bindDrawing(target, overlayer)
    return () => {
      target.removeEventListener('load', handleLoadBlock)
      target.removeEventListener('show-annotation', handleShowBlock)
      bound = false
      pen.unbind()
      unbindDrawing()
      stopSelection()
      setActiveMark(null)
    }
  }, [bindDrawing, closeActiveMark, enabled, getDrawn, getSession, hideSelection, listenForSelection, mint, openMark, stopSelection])

  const highlight = useCallback((key: string) => {
    if (!session || !selection) return
    const now = Date.now()
    session.put(mint(now), epubTextMarkBlock({
      now, quote: selection.text, cfi: selection.cfi, place: getPlaceRef.current(), color: key,
    }))
    rememberColor(key)
    clearSelection()
  }, [clearSelection, mint, rememberColor, selection, session])

  const removeMark = useCallback((id: string) => {
    session?.remove(id)
    setActiveMark(null)
  }, [session])

  const undoLastMark = useCallback((): boolean => {
    const undone = undoLast()
    if (undone) setActiveMark(null)
    return undone
  }, [undoLast])

  /** The page turned: bars pinned to the screen now point at nothing. */
  const dismiss = useCallback(() => {
    // Writing a note on the mark (a textarea, or the InlineEditorBlock's
    // contenteditable) keeps the bar open through a page turn.
    const active = document.activeElement
    if (active instanceof HTMLTextAreaElement || (active instanceof HTMLElement && active.isContentEditable)) return
    setActiveMark(null)
    dismissSelection()
  }, [dismissSelection])

  return {
    colors: READING_HIGHLIGHT_COLORS_BLOCK,
    colorKey,
    selection,
    activeMark,
    activeEntry: activeMark ? marks.find((entry) => entry.id === activeMark.id) ?? null : null,
    source: session?.source ?? null,
    openBook,
    bindView,
    highlight,
    updateMark,
    removeMark,
    undoLastMark,
    canUndo,
    clearSelection,
    holdSelection,
    closeActiveMark,
    dismiss,
  }
}
