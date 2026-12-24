import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import {
  resolvePdfLinkPeekTargetBlock,
  type PdfLinkPeekTargetBlock,
  type PdfPageLinkBlock,
} from '@/components/lego_blocks/units/pdfPageLinksBlock'
import type { PdfPageLinkHandlersBlock } from '@/components/lego_blocks/units/PdfPageCanvasBlock'
import { openExternalUrlOrch } from '@/services/orchestrators/fileSystemOrch'

/* The links of a PDF. Hovering a citation or figure reference shows a crop of
   where it points (PdfLinkPeekBlock); clicking goes there. A tap on touch opens
   the peek instead, since there is no hover to preview with.

   Hover timing: open waits a beat so a pointer crossing a paragraph full of citations does
   not strobe cards; close waits a beat so the pointer can travel from the link
   into the card without it vanishing on the way. A token discards resolutions
   that finish after the pointer has already moved on. Timers here run only in
   response to pointer movement (docs/contracts/ENERGY.md). */

const OPEN_DELAY_MS_BLOCK = 280
const CLOSE_DELAY_MS_BLOCK = 220

export interface PdfLinkPeekStateBlock {
  target: PdfLinkPeekTargetBlock
  anchor: DOMRect
  touch: boolean
}

export function usePdfLinkPeekBlock({ doc, viewportRef, goTo }: {
  doc: PDFDocumentProxy | null
  viewportRef: MutableRefObject<HTMLElement | null>
  /** Goes to a place in the document, and leaves the way back. */
  goTo: (page: number, destTop: number | null) => void
}): {
  peek: PdfLinkPeekStateBlock | null
  /** The pointer is on the card. */
  holdPeek: () => void
  leavePeek: () => void
  /** Goes to where the open card points. */
  goToPeeked: () => void
  /** For every page. The same object for the life of the reader, so a page does not render again because the reader did. */
  linkHandlers: PdfPageLinkHandlersBlock
} {
  const [peek, setPeek] = useState<PdfLinkPeekStateBlock | null>(null)
  const timerRef = useRef<number | null>(null)
  const tokenRef = useRef(0)

  const clearTimerBlock = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }, [])

  useEffect(() => clearTimerBlock, [clearTimerBlock])

  const openPeek = useCallback((
    link: Extract<PdfPageLinkBlock, { kind: 'internal' }>,
    anchor: DOMRect,
    options: { immediate?: boolean; touch?: boolean } = {},
  ) => {
    if (!doc) return
    clearTimerBlock()
    const token = ++tokenRef.current
    const runBlock = async () => {
      const target = await resolvePdfLinkPeekTargetBlock(doc, link).catch(() => null)
      if (token !== tokenRef.current || !target) return
      setPeek({ target, anchor, touch: options.touch ?? false })
    }
    if (options.immediate) void runBlock()
    else timerRef.current = window.setTimeout(() => { timerRef.current = null; void runBlock() }, OPEN_DELAY_MS_BLOCK)
  }, [clearTimerBlock, doc])

  const leavePeek = useCallback(() => {
    clearTimerBlock()
    tokenRef.current += 1
    timerRef.current = window.setTimeout(() => { timerRef.current = null; setPeek(null) }, CLOSE_DELAY_MS_BLOCK)
  }, [clearTimerBlock])

  const holdPeek = clearTimerBlock

  const closePeek = useCallback(() => {
    clearTimerBlock()
    tokenRef.current += 1
    setPeek(null)
  }, [clearTimerBlock])

  /* The card is anchored to where the link was; once the page moves it points
     at nothing, so any scroll closes it. A tap-opened card also closes on a
     tap anywhere else. */
  useEffect(() => {
    const viewport = viewportRef.current
    if (!peek || !viewport) return
    const onPointerDown = (event: PointerEvent) => {
      if (!(event.target instanceof Element) || !event.target.closest('[data-pdf-link-peek]')) closePeek()
    }
    viewport.addEventListener('scroll', closePeek, { passive: true })
    if (peek.touch) window.addEventListener('pointerdown', onPointerDown)
    return () => {
      viewport.removeEventListener('scroll', closePeek)
      window.removeEventListener('pointerdown', onPointerDown)
    }
  }, [closePeek, peek, viewportRef])

  const handlersRef = useRef<PdfPageLinkHandlersBlock | null>(null)
  handlersRef.current = {
    onEnter: ({ link, anchor }) => {
      if (link.kind === 'internal') openPeek(link, anchor)
    },
    onLeave: leavePeek,
    onActivate: ({ link, anchor, pointerType }) => {
      if (link.kind === 'external') {
        void openExternalUrlOrch(link.url).catch(() => undefined)
        return
      }
      if (pointerType === 'touch') {
        openPeek(link, anchor, { immediate: true, touch: true })
        return
      }
      closePeek()
      if (!doc) return
      void resolvePdfLinkPeekTargetBlock(doc, link)
        .then((target) => { if (target) goTo(target.pageNumber, target.destTop) })
        .catch(() => undefined)
    },
  }
  const linkHandlers = useMemo<PdfPageLinkHandlersBlock>(() => ({
    onEnter: (event) => handlersRef.current?.onEnter(event),
    onLeave: () => handlersRef.current?.onLeave(),
    onActivate: (event) => handlersRef.current?.onActivate(event),
  }), [])

  const goToPeeked = () => {
    closePeek()
    if (peek) goTo(peek.target.pageNumber, peek.target.destTop)
  }

  return { peek, holdPeek, leavePeek, goToPeeked, linkHandlers }
}
