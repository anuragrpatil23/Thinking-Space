import { useCallback, useEffect, useRef, useState } from 'react'

/* Tracks a live text selection inside a container.

   Driven by `selectionchange` with a settle delay rather than by `pointerup`,
   because on iOS those are not the same moment. A touch selection begins with a
   long press and is then adjusted by dragging the grab handles — the pointer
   goes up many times during that, usually while the selection is still partial
   or briefly collapsed. Acting on `pointerup` therefore fires early, sees the
   wrong range, and then never fires again once the reader is happy with what
   they have selected. `selectionchange` fires for handle drags too, so waiting
   for it to go quiet is the only signal that means "this is the selection". */

const SELECTION_SETTLE_MS_BLOCK = 220
/* How long a touch on the selection's own controls keeps the captured
   selection alive after the browser has collapsed the real one. */
const SELECTION_HOLD_MS_BLOCK = 900

export interface TextSelectionStateBlock {
  /** Bounding rect of the selected text in client coordinates. */
  rect: DOMRect | null
  /** One rect per selected run of text, as captured when the selection settled. */
  rects: readonly DOMRect[]
  text: string
  /** A copy of the selected range, which outlives the live selection. */
  range: Range | null
  clearSelection: () => void
  /** Call when a control acting on the selection is touched. On iOS that touch
   *  collapses the live selection before the control's click arrives —
   *  `preventDefault` on the pointer event does not stop it — so the captured
   *  selection is what the control must act on, and it has to outlive the
   *  collapse. Without this, tapping "Highlight" on an iPad did nothing.
   *  A control that needs a second tap asks for longer; 0 lets go now. */
  holdSelection: (holdMs?: number) => void
}

/* The selected text itself, node by node.

   `range.getBoundingClientRect()` and `range.getClientRects()` are not safe
   here: pdf.js keeps an `.endOfContent` element in every text layer and
   stretches it during a selection so the selection does not jump, and its box
   is part of the range's geometry. On a real page that put the selection's
   bottom at the bottom of the page — the action bar appeared a third of a
   screen below the words. Walking the text nodes inside the range and
   measuring only those gives the words and nothing else. `within` keeps to the
   part of the selection inside one element, such as one page. */
export function captureSelectionBlock(range: Range, within?: Element): { rects: DOMRect[]; text: string } {
  const root = range.commonAncestorContainer
  const doc = root.ownerDocument ?? document
  const nodes: Text[] = []
  if (root.nodeType === Node.TEXT_NODE) {
    nodes.push(root as Text)
  } else {
    const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (range.intersectsNode(node)) nodes.push(node as Text)
    }
  }

  const rects: DOMRect[] = []
  const parts: string[] = []
  for (const node of nodes) {
    if (node.parentElement?.closest('.endOfContent')) continue
    if (within && !within.contains(node)) continue
    const start = node === range.startContainer ? range.startOffset : 0
    const end = node === range.endContainer ? range.endOffset : node.length
    if (end <= start) continue
    const piece = doc.createRange()
    piece.setStart(node, start)
    piece.setEnd(node, end)
    let drawn = false
    for (const rect of Array.from(piece.getClientRects())) {
      if (rect.width > 1 && rect.height > 1) {
        rects.push(rect)
        drawn = true
      }
    }
    if (drawn) parts.push(piece.toString())
  }
  return { rects, text: parts.join(' ').replace(/\s+/g, ' ').trim() }
}

function boundsOfBlock(rects: readonly DOMRect[]): DOMRect {
  let left = Infinity
  let top = Infinity
  let right = -Infinity
  let bottom = -Infinity
  for (const rect of rects) {
    left = Math.min(left, rect.left); top = Math.min(top, rect.top)
    right = Math.max(right, rect.right); bottom = Math.max(bottom, rect.bottom)
  }
  return new DOMRect(left, top, right - left, bottom - top)
}

function isInViewBlock(words: DOMRect, container: DOMRect): boolean {
  return words.right > Math.max(0, container.left) && words.left < Math.min(window.innerWidth, container.right)
    && words.bottom > Math.max(0, container.top) && words.top < Math.min(window.innerHeight, container.bottom)
}

interface CapturedSelectionBlock {
  rect: DOMRect | null
  rects: readonly DOMRect[]
  text: string
  range: Range | null
}

const NO_SELECTION_BLOCK: CapturedSelectionBlock = { rect: null, rects: [], text: '', range: null }

export function useTextSelectionBlock(params: {
  containerRef: React.RefObject<HTMLElement | null>
  enabled: boolean
}): TextSelectionStateBlock {
  const { containerRef, enabled } = params
  const [state, setState] = useState<CapturedSelectionBlock>(NO_SELECTION_BLOCK)
  const timerRef = useRef<number | null>(null)
  const holdUntilRef = useRef(0)
  const scheduleRef = useRef<() => void>(() => {})

  useEffect(() => {
    if (!enabled) {
      setState(NO_SELECTION_BLOCK)
      return
    }

    const dropBlock = () => {
      /* A control is being touched: the collapse is that touch, not the
         reader abandoning the selection. */
      if (Date.now() < holdUntilRef.current) return
      setState((prev) => (prev.rect === null ? prev : NO_SELECTION_BLOCK))
    }

    const sampleBlock = () => {
      timerRef.current = null
      const selection = window.getSelection()
      const container = containerRef.current

      if (!selection || !container || selection.isCollapsed || selection.rangeCount === 0) {
        dropBlock()
        return
      }

      const range = selection.getRangeAt(0)
      /* A selection in the sidebar or a dialog is not ours to act on. */
      if (!container.contains(range.commonAncestorContainer)) {
        dropBlock()
        return
      }

      const captured = captureSelectionBlock(range)
      if (captured.rects.length === 0) return
      /* A finger held on blank paper selects the nearest words, which may be on the page before,
         out of view: a colour tapped then marked what nobody saw. */
      if (!isInViewBlock(boundsOfBlock(captured.rects), container.getBoundingClientRect())) {
        dropBlock()
        return
      }

      setState({ rect: boundsOfBlock(captured.rects), rects: captured.rects, text: captured.text, range: range.cloneRange() })
    }

    const scheduleBlock = () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
      timerRef.current = window.setTimeout(sampleBlock, SELECTION_SETTLE_MS_BLOCK)
    }

    scheduleRef.current = scheduleBlock
    document.addEventListener('selectionchange', scheduleBlock)
    /* The captured rects are in client coordinates, so a scroll under a
       standing selection makes them wrong without any selectionchange. */
    document.addEventListener('scroll', scheduleBlock, { capture: true, passive: true })
    return () => {
      scheduleRef.current = () => {}
      document.removeEventListener('selectionchange', scheduleBlock)
      document.removeEventListener('scroll', scheduleBlock, { capture: true })
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current)
        timerRef.current = null
      }
    }
  }, [containerRef, enabled])

  const clearSelection = useCallback(() => {
    holdUntilRef.current = 0
    window.getSelection()?.removeAllRanges()
    setState(NO_SELECTION_BLOCK)
  }, [])

  const holdSelection = useCallback((holdMs: number = SELECTION_HOLD_MS_BLOCK) => {
    holdUntilRef.current = Date.now() + holdMs
    /* If the touch turns out not to be a tap on a control, look again once
       the hold has run out rather than leaving a bar up for a selection that
       is gone. One shot, not a poll. */
    window.setTimeout(() => scheduleRef.current(), holdMs + 20)
  }, [])

  return { rect: state.rect, rects: state.rects, text: state.text, range: state.range, clearSelection, holdSelection }
}
