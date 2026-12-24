import { useCallback, useRef, useState } from 'react'
import {
  epubCfiBlock,
  epubRangeRectInWindowBlock,
  type EpubMarkViewBlock,
} from '@/components/lego_blocks/units/epubMarkDrawingBlock'

const SELECTION_SETTLE_MS_BLOCK = 240
const SELECTION_HOLD_MS_BLOCK = 900

export interface EpubSelectionBlock {
  rect: DOMRect
  cfi: string
  text: string
}

/* The words selected in a book. Selection happens in the iframe's document, so
   it is listened for there and its rects are moved into this window's
   coordinates before the bar is placed. */
export function useEpubSelectionBlock() {
  const [selection, setSelection] = useState<EpubSelectionBlock | null>(null)
  const docRef = useRef<Document | null>(null)
  const holdUntilRef = useRef(0)
  const timersRef = useRef(new Set<number>())

  /** Follows the selection in one section. */
  const listenForSelection = useCallback((doc: Document, index: number, params: {
    view: EpubMarkViewBlock
    /** True while the pen is down: what it drags over is not a selection. */
    isPenDown: () => boolean
    onSelect: () => void
  }) => {
    const { view, isPenDown, onSelect } = params
    const timers = timersRef.current
    let timer: number | null = null
    const sampleBlock = () => {
      timer = null
      const live = doc.getSelection()
      if (!live || live.isCollapsed || live.rangeCount === 0) {
        /* A touch on the bar may collapse the selection before its click. */
        if (Date.now() >= holdUntilRef.current && docRef.current === doc) {
          docRef.current = null
          setSelection(null)
        }
        return
      }
      if (isPenDown()) return
      const range = live.getRangeAt(0)
      const rect = epubRangeRectInWindowBlock(range)
      const text = live.toString().replace(/\s+/g, ' ').trim()
      if (!rect || !text) return
      const cfi = epubCfiBlock(view, index, range)
      if (cfi === null) return
      docRef.current = doc
      onSelect()
      setSelection({ rect, cfi, text })
    }
    doc.addEventListener('selectionchange', () => {
      if (timer !== null) {
        window.clearTimeout(timer)
        timers.delete(timer)
      }
      timer = window.setTimeout(sampleBlock, SELECTION_SETTLE_MS_BLOCK)
      timers.add(timer)
    })
  }, [])

  /** The view is going: nothing it was still waiting for may arrive. */
  const stopSelection = useCallback(() => {
    for (const timer of timersRef.current) window.clearTimeout(timer)
    timersRef.current.clear()
    setSelection(null)
  }, [])

  /** Closes the bar and leaves the words selected in the page. */
  const hideSelection = useCallback(() => setSelection(null), [])

  const clearSelection = useCallback(() => {
    holdUntilRef.current = 0
    docRef.current?.getSelection()?.removeAllRanges()
    docRef.current = null
    setSelection(null)
  }, [])

  const holdSelection = useCallback(() => {
    holdUntilRef.current = Date.now() + SELECTION_HOLD_MS_BLOCK
  }, [])

  /** The page turned: the bar goes, unless a touch on it is under way. */
  const dismissSelection = useCallback(() => {
    if (Date.now() >= holdUntilRef.current) setSelection(null)
  }, [])

  return { selection, listenForSelection, stopSelection, hideSelection, clearSelection, holdSelection, dismissSelection }
}
