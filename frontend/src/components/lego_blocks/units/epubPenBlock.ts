import {
  epubBandElementsBlock,
  epubMarkRgbBlock,
  epubSectionOverlayBlock,
  epubStrokeElementBlock,
  epubSvgGroupBlock,
  type EpubMarkViewBlock,
} from '@/components/lego_blocks/units/epubMarkDrawingBlock'
import {
  createEpubInkWriterBlock,
  epubPenWidthBlock,
  writeEpubPenHighlightBlock,
  type EpubMarkDeskBlock,
} from '@/components/lego_blocks/units/epubMarkWriterBlock'
import { extendEpubBandBlock, type EpubPointBlock } from '@/components/lego_blocks/units/epubPencilGeometryBlock'
import type { PdfMarkStyleBlock } from '@/services/lego_blocks/units/pdfMarkStyleBlock'

// The Pencil in a book. It is heard in each section's own document. As in the
// PDF reader there is no draw mode: a pen touching the page does what the pen
// menu says (draw, highlight, erase); a finger scrolls and selects.

interface EpubPenStrokeBlock {
  doc: Document
  index: number
  tool: PdfMarkStyleBlock['penTool']
  pointerId: number
  points: EpubPointBlock[]
  band: Range | null
  /* The wet ink or band preview, in the section's overlay. */
  wet: SVGElement | null
  frame: number | null
  erasedUpTo: number
}

function isStylusTouchBlock(event: TouchEvent): boolean {
  for (const list of [event.touches, event.changedTouches]) {
    for (let index = 0; index < list.length; index += 1) {
      if ((list[index] as Touch & { touchType?: string }).touchType === 'stylus') return true
    }
  }
  return false
}

/* The nib's path for the pen, the band over the words for the highlighter. */
function paintWetStrokeBlock(wet: SVGElement, pen: EpubPenStrokeBlock, style: PdfMarkStyleBlock) {
  wet.replaceChildren()
  if (pen.tool === 'pen') {
    wet.append(epubStrokeElementBlock(pen.points, style.penColorKey, epubPenWidthBlock(style.nib)))
  } else if (pen.tool === 'highlighter' && pen.band) {
    wet.setAttribute('fill', epubMarkRgbBlock(style.highlightColorKey))
    wet.style.opacity = '0.35'
    wet.append(...epubBandElementsBlock(pen.band))
  }
}

export function createEpubPenBlock(params: {
  view: EpubMarkViewBlock
  desk: EpubMarkDeskBlock
  eraseAt: (doc: Document, points: readonly EpubPointBlock[]) => void
  /** The pen touched the page: whatever was open for a finger closes. */
  onDown: () => void
}) {
  const { view, desk, eraseAt, onDown } = params
  const ink = createEpubInkWriterBlock(desk, view)
  let current: EpubPenStrokeBlock | null = null
  /* Section documents come and go with page turns. Their listeners are not
     removed one by one (holding a cleanup per document would keep every
     document read so far alive); they go quiet when the view is unbound. */
  let bound = true

  const erase = (doc: Document, points: readonly EpubPointBlock[]) => {
    if (!desk.session() || points.length === 0) return
    eraseAt(doc, points)
    /* The next stroke must not join a word that has just been rubbed at. */
    ink.endWord()
  }

  /* The stroke on screen while the pen is down. Once per frame. */
  const paintWet = (pen: EpubPenStrokeBlock) => {
    if (pen.frame !== null) return
    pen.frame = window.requestAnimationFrame(() => {
      pen.frame = null
      if (current !== pen) return
      if (!pen.wet) {
        const host = epubSectionOverlayBlock(view, pen.doc)
        if (!host) return
        pen.wet = epubSvgGroupBlock()
        host.append(pen.wet)
      }
      paintWetStrokeBlock(pen.wet, pen, desk.penStyle())
    })
  }

  const listen = (doc: Document, index: number) => {
    /* A Pencil never scrolls, turns or selects. WebKit decides a touch is a
       scroll in its own touch pipeline before any pointer handler is asked,
       so the stylus touch is cancelled at touchstart (the PDF reader's
       lesson, reference/blocks/reading-marks-ink-and-position.md), and kept
       from the page-turn swipe listening on the same document. */
    const onTouch = (touchEvent: TouchEvent) => {
      if (!bound || !desk.session() || !isStylusTouchBlock(touchEvent)) return
      touchEvent.stopImmediatePropagation()
      if (touchEvent.cancelable) touchEvent.preventDefault()
    }
    /* Selection stays switched on (the caret hit-test needs it) and is
       refused here while the pen is down instead. */
    const onSelectStart = (selectEvent: Event) => {
      if (current) selectEvent.preventDefault()
    }

    const onPointerDown = (pointer: PointerEvent) => {
      if (!bound || pointer.pointerType !== 'pen' || !desk.session()) return
      pointer.preventDefault()
      const tool = desk.penStyle().penTool
      const point = { x: pointer.clientX, y: pointer.clientY }
      ;(pointer.target as Element | null)?.setPointerCapture?.(pointer.pointerId)
      doc.getSelection()?.removeAllRanges()
      doc.documentElement.style.setProperty('-webkit-touch-callout', 'none')
      onDown()
      const pen: EpubPenStrokeBlock = {
        doc, index, tool, pointerId: pointer.pointerId, points: [point], band: null, wet: null, frame: null, erasedUpTo: 1,
      }
      current = pen
      if (tool === 'eraser') erase(doc, [point])
      else if (tool === 'highlighter') pen.band = extendEpubBandBlock(doc, null, [point])
      paintWet(pen)
    }

    const onPointerMove = (pointer: PointerEvent) => {
      const pen = current
      if (!pen || pen.doc !== doc || pointer.pointerId !== pen.pointerId) return
      pointer.preventDefault()
      /* Coalesced samples recover what the browser batched into this
         frame; without them a fast stroke is visibly polygonal. */
      const coalesced = typeof pointer.getCoalescedEvents === 'function' ? pointer.getCoalescedEvents() : []
      const samples = (coalesced.length > 0 ? coalesced : [pointer]).map((sample) => ({ x: sample.clientX, y: sample.clientY }))
      pen.points.push(...samples)
      if (pen.tool === 'eraser') {
        erase(doc, pen.points.slice(pen.erasedUpTo - 1))
        pen.erasedUpTo = pen.points.length
        return
      }
      if (pen.tool === 'highlighter') {
        pen.band = extendEpubBandBlock(doc, pen.band, samples.filter((_, i) => i % 2 === 0 || i === samples.length - 1))
      }
      paintWet(pen)
    }

    const onPointerUp = (pointer: PointerEvent) => {
      const pen = current
      if (!pen || pen.doc !== doc || pointer.pointerId !== pen.pointerId) return
      pointer.preventDefault()
      current = null
      doc.documentElement.style.removeProperty('-webkit-touch-callout')
      doc.getSelection()?.removeAllRanges()
      if (pen.frame !== null) window.cancelAnimationFrame(pen.frame)
      if (pointer.type !== 'pointercancel') {
        if (pen.tool === 'pen') ink.write(doc, index, pen.points)
        else if (pen.tool === 'highlighter') writeEpubPenHighlightBlock(desk, view, index, pen.band)
      }
      /* The committed mark is drawn a frame or two later; dropping the wet
         copy now would blink. */
      const wet = pen.wet
      if (wet) window.requestAnimationFrame(() => window.requestAnimationFrame(() => wet.remove()))
    }

    const touchTypes = ['touchstart', 'touchmove', 'touchend', 'touchcancel'] as const
    for (const type of touchTypes) doc.addEventListener(type, onTouch, { capture: true, passive: false })
    doc.addEventListener('selectstart', onSelectStart)
    doc.addEventListener('pointerdown', onPointerDown)
    doc.addEventListener('pointermove', onPointerMove)
    doc.addEventListener('pointerup', onPointerUp)
    doc.addEventListener('pointercancel', onPointerUp)
  }

  return {
    listen,
    isDown: () => current !== null,
    unbind: () => { bound = false; current = null; ink.endWord() },
  }
}
