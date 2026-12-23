import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import {
  READING_HIGHLIGHT_COLORS_BLOCK,
  useReadingMarkColorBlock,
} from '@/components/lego_blocks/hooks/shared/useReadingMarkColorBlock'
import {
  epubReadingSourceOrch,
  mintReadingMarkIdOrch,
  openReadingMarksOrch,
  resolveReadingMarkRgbOrch,
  type LiveReadingMarkBlock,
  type ReadingMarkBlock,
  type ReadingMarksSessionOrch,
} from '@/services/orchestrators/readingMarksOrch'
import {
  READING_MARK_STROKE_UNIT_BLOCK,
  packReadingMarkStrokeBlock,
  unpackReadingMarkStrokeBlock,
} from '@/services/lego_blocks/units/readingMarkBlock'
import { simplifyStrokeBlock } from '@/services/lego_blocks/units/pdfAnnotationGeometryBlock'
import {
  resolvePdfStrokeThicknessBlock,
  type PdfMarkStyleBlock,
} from '@/services/lego_blocks/units/pdfMarkStyleBlock'
import {
  EPUB_INK_SCALE_BLOCK,
  epubAnchorBlockForStrokeBlock,
  epubBlockOriginBlock,
  epubPointToSegmentBlock,
  epubRangeTextBlock,
  epubStrokePathBlock,
  epubWordsMarkedByStrokeBlock,
  expandEpubRangeToWordsBlock,
  extendEpubBandBlock,
  fromEpubInkUnitsBlock,
  toEpubInkUnitsBlock,
  type EpubPointBlock,
} from '@/components/lego_blocks/units/epubPencilGeometryBlock'

/* Highlights and Pencil ink in an EPUB, on the same store and bars as every
   other reader.

   The book renders inside foliate's iframes, so several things differ from the
   PDF and markdown readers and are all handled here:

   - **Where a mark is** is a CFI, the EPUB standard's address for a range of
     text, which survives a change of font size or page width. Ink is
     addressed by the CFI of the block it was written beside, its points
     relative to that block (epubPencilGeometryBlock).
   - **Drawing** is foliate's overlayer, which sits over each section and
     scrolls with its pages: this hook says which CFIs carry marks and draws
     them when foliate asks.
   - **Selection** happens in the iframe's document, so it is listened for
     there and its rects are moved into this window's coordinates before the
     bar is placed.
   - **The Pencil** is heard in the iframe's document too. As in the PDF
     reader there is no draw mode: a pen touching the page does what the pen
     menu says (draw, highlight, erase); a finger scrolls and selects.
   - **Taps** are hit-tested here, not by foliate: foliate finds an annotation
     by its range's boxes, and ink's range is its whole paragraph, so a tap
     anywhere in a paragraph with a margin note would open the note, and a tap
     on the note itself (in the margin, outside the paragraph) would not.

   A mark is re-addressed by CFI only. Re-finding by quote when a CFI no longer
   resolves (a re-published edition) is not done yet; such a mark is not drawn
   and stays in the store. Ink on words is kept as drawn; redrawing it as a
   decoration after a reflow (HIGHLIGHTS.md, "Ink") is not done yet either. */

const SELECTION_SETTLE_MS_BLOCK = 240
const SELECTION_HOLD_MS_BLOCK = 900
const EMPTY_LIVE_BLOCK: readonly LiveReadingMarkBlock[] = []
/* Strokes this close in time and place are one mark: a handwritten word. */
const INK_GROUP_WINDOW_MS_BLOCK = 1500
const INK_GROUP_REACH_PX_BLOCK = 48
/* A third of a CSS pixel: nothing the reader could see is dropped. */
const INK_SIMPLIFY_PX_BLOCK = 0.33
/* The pen nib in CSS px per unit of the PDF reader's nib thickness. */
const INK_PX_PER_NIB_BLOCK = 1.25
const ERASER_RADIUS_PX_BLOCK = 9
const TAP_REACH_PX_BLOCK = 12
const SVG_NS_BLOCK = 'http://www.w3.org/2000/svg'

/** One section's content, as foliate's renderer lists it. */
interface EpubRenderedSectionBlock {
  doc: Document
  index: number
  overlayer?: { element: SVGElement }
}

/** The parts of foliate's view this hook uses. */
export interface EpubMarkViewBlock extends EventTarget {
  addAnnotation(annotation: { value: string }): Promise<unknown>
  deleteAnnotation(annotation: { value: string }): Promise<unknown>
  getCFI(index: number, range: Range): string
  renderer?: { getContents?: () => EpubRenderedSectionBlock[] }
}

export interface EpubOverlayerBlock {
  highlight: (rects: unknown, options?: { color?: string }) => unknown
}

export interface EpubSelectionBlock {
  rect: DOMRect
  cfi: string
  text: string
}

/* What is drawn at one CFI: a highlight, the ink written beside that block,
   or (rarely: a highlight of exactly one whole block) both. */
interface EpubDrawEntryBlock {
  text: { id: string; color: string } | null
  inks: LiveReadingMarkBlock[]
  /* Changes whenever what is drawn here would. */
  signature: string
}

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

/* A range inside a book iframe, as a rect in this window. */
function rangeRectInWindowBlock(range: Range): DOMRect | null {
  const frame = range.startContainer.ownerDocument?.defaultView?.frameElement
  const origin = frame?.getBoundingClientRect()
  let left = Infinity
  let top = Infinity
  let right = -Infinity
  let bottom = -Infinity
  for (const rect of Array.from(range.getClientRects())) {
    if (rect.width < 1 || rect.height < 1) continue
    left = Math.min(left, rect.left); top = Math.min(top, rect.top)
    right = Math.max(right, rect.right); bottom = Math.max(bottom, rect.bottom)
  }
  if (!Number.isFinite(left)) return null
  return new DOMRect(left + (origin?.left ?? 0), top + (origin?.top ?? 0), right - left, bottom - top)
}

function isStylusTouchBlock(event: TouchEvent): boolean {
  for (const list of [event.touches, event.changedTouches]) {
    for (let index = 0; index < list.length; index += 1) {
      if ((list[index] as Touch & { touchType?: string }).touchType === 'stylus') return true
    }
  }
  return false
}

function rgbBlock(color: string): string {
  const [r, g, b] = resolveReadingMarkRgbOrch(color)
  return `rgb(${r} ${g} ${b})`
}

/* The origin ink is drawn from: the block's first box, which is what foliate
   hands the draw for a range around the whole block. */
function inkOriginFromRectsBlock(rects: readonly DOMRect[]) {
  const first = rects.find((rect) => rect.width >= 1)
  return first ? { left: first.left, top: first.top, width: first.width } : null
}

function inkStrokesInPageBlock(mark: ReadingMarkBlock, origin: { left: number; top: number; width: number }): EpubPointBlock[][] {
  return (mark.strokes ?? []).map((stroke) =>
    fromEpubInkUnitsBlock(unpackReadingMarkStrokeBlock(stroke, mark.dims ?? 2, mark.unit ?? READING_MARK_STROKE_UNIT_BLOCK), origin))
}

function nearStrokeBlock(stroke: readonly EpubPointBlock[], point: EpubPointBlock, reach: number): boolean {
  for (let index = 0; index < stroke.length; index += 1) {
    if (epubPointToSegmentBlock(point, stroke[index], stroke[index + 1] ?? stroke[index]) <= reach) return true
  }
  return false
}

function drawInkBlock(group: SVGElement, mark: ReadingMarkBlock, origin: { left: number; top: number; width: number }) {
  const width = Math.max(0.75, (mark.width ?? 3) * (origin.width / EPUB_INK_SCALE_BLOCK))
  for (const stroke of inkStrokesInPageBlock(mark, origin)) {
    const path = document.createElementNS(SVG_NS_BLOCK, 'path')
    path.setAttribute('d', epubStrokePathBlock(stroke))
    path.setAttribute('fill', 'none')
    path.setAttribute('stroke', rgbBlock(mark.color))
    path.setAttribute('stroke-width', String(width))
    path.setAttribute('stroke-linecap', 'round')
    path.setAttribute('stroke-linejoin', 'round')
    group.append(path)
  }
}

export function useEpubReadingMarksBlock(params: {
  path: string
  /** False for a book assembled in memory: its CFIs do not outlive a rebuild. */
  enabled: boolean
  /** Where the reader is now, recorded on a new mark. */
  getPlace: () => { fraction: number; chapter: string }
  /** What the Pencil does now, and in which colour and nib. */
  getPenStyle: () => PdfMarkStyleBlock
}) {
  const { path, enabled, getPlace, getPenStyle } = params
  const [session, setSession] = useState<ReadingMarksSessionOrch | null>(null)
  const [view, setView] = useState<EpubMarkViewBlock | null>(null)
  const [selection, setSelection] = useState<EpubSelectionBlock | null>(null)
  const [activeMark, setActiveMark] = useState<{ id: string; x: number; y: number } | null>(null)
  const { colorKey, rememberColor } = useReadingMarkColorBlock()

  const sessionRef = useRef<ReadingMarksSessionOrch | null>(null)
  sessionRef.current = session
  const overlayerRef = useRef<EpubOverlayerBlock | null>(null)
  /* cfi -> what is drawn there. Read by foliate's draw events and by taps,
     which arrive outside React's render. */
  const byCfiRef = useRef<Map<string, EpubDrawEntryBlock>>(new Map())
  const drawnRef = useRef<Map<string, string>>(new Map())
  /* cfi -> the boxes it was last drawn over, in its section's coordinates. */
  const drawnRectsRef = useRef<Map<string, { doc: Document; rects: DOMRect[] }>>(new Map())
  const selectionDocRef = useRef<Document | null>(null)
  /* Marks made in this sitting, oldest first: what Undo takes back. */
  const madeHereRef = useRef<string[]>([])
  const mintMark = useCallback((now: number) => {
    const id = mintReadingMarkIdOrch(now)
    madeHereRef.current.push(id)
    return id
  }, [])
  const holdUntilRef = useRef(0)
  const ownTapAtRef = useRef(0)
  const penRef = useRef<EpubPenStrokeBlock | null>(null)
  const lastInkRef = useRef<{
    id: string
    doc: Document
    at: number
    box: [number, number, number, number]
    origin: { left: number; top: number; width: number }
  } | null>(null)
  const getPlaceRef = useRef(getPlace)
  getPlaceRef.current = getPlace
  const getPenStyleRef = useRef(getPenStyle)
  getPenStyleRef.current = getPenStyle

  const subscribe = useCallback((listener: () => void) =>
    session ? session.subscribe(listener) : () => {}, [session])
  const marks = useSyncExternalStore(subscribe, () => session?.getLive() ?? EMPTY_LIVE_BLOCK)

  /** Called once the book is open: its identifier names the mark folder. */
  const openBook = useCallback((identifier: string | null | undefined): (() => void) => {
    if (!enabled) return () => {}
    madeHereRef.current = []
    const opened = openReadingMarksOrch(epubReadingSourceOrch(path, identifier ?? null))
    setSession(opened)
    return () => {
      opened.close()
      setSession((current) => (current === opened ? null : current))
    }
  }, [enabled, path])

  /** Called when the foliate view is created. Returns its undo. */
  const bindView = useCallback((target: EpubMarkViewBlock, overlayer: EpubOverlayerBlock): (() => void) => {
    if (!enabled) return () => {}
    overlayerRef.current = overlayer
    drawnRef.current = new Map()
    drawnRectsRef.current = new Map()
    const timers = new Set<number>()
    /* Section documents come and go with page turns. Their listeners are not
       removed one by one (holding a cleanup per document would keep every
       document read so far alive); they go quiet when the view is unbound. */
    let bound = true

    const overlayElementForBlock = (doc: Document): SVGElement | null =>
      target.renderer?.getContents?.().find((content) => content.doc === doc)?.overlayer?.element ?? null

    /* The mark under a point in a section, or null. Ink is tested against its
       strokes and text against its boxes; among several hits the smallest
       wins, ink at a tenth of its box (handwriting is mostly empty space). */
    const hitTestBlock = (doc: Document, point: EpubPointBlock): string | null => {
      let best: { id: string; area: number } | null = null
      for (const [cfi, drawn] of drawnRectsRef.current) {
        if (drawn.doc !== doc) continue
        const entry = byCfiRef.current.get(cfi)
        if (!entry) continue
        const origin = inkOriginFromRectsBlock(drawn.rects)
        if (origin) {
          for (const ink of entry.inks) {
            const strokes = inkStrokesInPageBlock(ink.mark, origin)
            if (!strokes.some((stroke) => nearStrokeBlock(stroke, point, TAP_REACH_PX_BLOCK))) continue
            let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity
            for (const stroke of strokes) for (const p of stroke) {
              minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x)
              minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y)
            }
            const area = Math.max(1, (maxX - minX) * (maxY - minY)) / 10
            if (!best || area < best.area) best = { id: ink.id, area }
          }
        }
        if (entry.text) {
          let inside = false
          let area = 0
          for (const rect of drawn.rects) {
            area += rect.width * rect.height
            if (point.x >= rect.left && point.x <= rect.right && point.y >= rect.top && point.y <= rect.bottom) inside = true
          }
          if (inside && (!best || area < best.area)) best = { id: entry.text.id, area }
        }
      }
      return best?.id ?? null
    }

    /* The eraser: ink a stroke at a time, a highlight whole. Reads the marks
       from the store, not from the last render (HIGHLIGHTS.md). */
    const eraseAtBlock = (doc: Document, points: readonly EpubPointBlock[]) => {
      const current = sessionRef.current
      if (!current || points.length === 0) return
      for (const [cfi, drawn] of drawnRectsRef.current) {
        if (drawn.doc !== doc) continue
        const entry = byCfiRef.current.get(cfi)
        if (!entry) continue
        if (entry.text) {
          const hit = points.some((point) => drawn.rects.some((rect) =>
            point.x >= rect.left && point.x <= rect.right && point.y >= rect.top && point.y <= rect.bottom))
          if (hit && current.get(entry.text.id)?.del === 0) current.remove(entry.text.id)
        }
        const origin = inkOriginFromRectsBlock(drawn.rects)
        if (!origin) continue
        for (const { id } of entry.inks) {
          const mark = current.get(id)
          if (!mark || mark.del !== 0 || !mark.strokes) continue
          const inPage = inkStrokesInPageBlock(mark, origin)
          const kept = mark.strokes.filter((_, index) =>
            !points.some((point) => nearStrokeBlock(inPage[index] ?? [], point, ERASER_RADIUS_PX_BLOCK)))
          if (kept.length === mark.strokes.length) continue
          if (kept.length === 0) current.remove(id)
          else current.put(id, { ...mark, strokes: kept })
        }
      }
      /* The next stroke must not join a word that has just been rubbed at. */
      lastInkRef.current = null
    }

    const commitInkBlock = (doc: Document, index: number, raw: EpubPointBlock[]) => {
      const current = sessionRef.current
      const points = simplifyStrokeBlock(raw, INK_SIMPLIFY_PX_BLOCK)
      if (!current || points.length < 2) return
      const style = getPenStyleRef.current()
      const now = Date.now()
      let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity
      for (const p of points) {
        minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x)
        minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y)
      }

      const last = lastInkRef.current
      const reach = INK_GROUP_REACH_PX_BLOCK
      if (last && last.doc === doc && now - last.at < INK_GROUP_WINDOW_MS_BLOCK
        && minX <= last.box[2] + reach && maxX >= last.box[0] - reach
        && minY <= last.box[3] + reach && maxY >= last.box[1] - reach) {
        const grown = current.get(last.id)
        if (grown && grown.del === 0) {
          current.put(last.id, {
            ...grown,
            strokes: [...(grown.strokes ?? []), packReadingMarkStrokeBlock(toEpubInkUnitsBlock(points, last.origin))],
            quote: grown.quote || epubWordsMarkedByStrokeBlock(doc, raw),
          })
          last.at = now
          last.box = [Math.min(last.box[0], minX), Math.min(last.box[1], minY), Math.max(last.box[2], maxX), Math.max(last.box[3], maxY)]
          return
        }
      }

      const block = epubAnchorBlockForStrokeBlock(doc, points)
      const origin = block ? epubBlockOriginBlock(block) : null
      if (!block || !origin) return
      const range = doc.createRange()
      range.selectNode(block)
      let cfi: string
      try {
        cfi = target.getCFI(index, range)
      } catch {
        return
      }
      const blockText = (block.textContent ?? '').replace(/\s+/g, ' ').trim()
      const place = getPlaceRef.current()
      const widthPx = resolvePdfStrokeThicknessBlock(style.nib) * INK_PX_PER_NIB_BLOCK
      const id = mintMark(now)
      current.put(id, {
        kind: 'ink',
        at: now,
        upd: now,
        /* The words it marks, else the text it was written beside: a
           handwritten note is shown without opening the book (rule 3). */
        quote: epubWordsMarkedByStrokeBlock(doc, raw) || blockText.slice(0, 400),
        loc: { cfi, block: blockText.slice(0, 200) },
        pos: Number(place.fraction.toFixed(5)),
        ...(place.chapter ? { where: place.chapter } : {}),
        color: style.penColorKey,
        origin: 'app',
        del: 0,
        strokes: [packReadingMarkStrokeBlock(toEpubInkUnitsBlock(points, origin))],
        dims: 2,
        unit: READING_MARK_STROKE_UNIT_BLOCK,
        width: Number(((widthPx * EPUB_INK_SCALE_BLOCK) / origin.width).toFixed(2)),
      })
      lastInkRef.current = { id, doc, at: now, box: [minX, minY, maxX, maxY], origin }
    }

    const commitPenHighlightBlock = (index: number, band: Range | null) => {
      const current = sessionRef.current
      const words = band ? expandEpubRangeToWordsBlock(band) : null
      if (!current || !words) return
      let cfi: string
      try {
        cfi = target.getCFI(index, words)
      } catch {
        return
      }
      const now = Date.now()
      const place = getPlaceRef.current()
      current.put(mintMark(now), {
        kind: 'text',
        style: 'highlight',
        at: now,
        upd: now,
        quote: epubRangeTextBlock(words),
        loc: { cfi },
        pos: Number(place.fraction.toFixed(5)),
        ...(place.chapter ? { where: place.chapter } : {}),
        color: getPenStyleRef.current().highlightColorKey,
        origin: 'app',
        del: 0,
      })
    }

    /* The stroke on screen while the pen is down: the nib's path for the pen,
       the band over the words for the highlighter. Once per frame. */
    const paintWetBlock = (pen: EpubPenStrokeBlock) => {
      if (pen.frame !== null) return
      pen.frame = window.requestAnimationFrame(() => {
        pen.frame = null
        if (penRef.current !== pen) return
        if (!pen.wet) {
          const host = overlayElementForBlock(pen.doc)
          if (!host) return
          pen.wet = document.createElementNS(SVG_NS_BLOCK, 'g')
          host.append(pen.wet)
        }
        const style = getPenStyleRef.current()
        pen.wet.replaceChildren()
        if (pen.tool === 'pen') {
          const path = document.createElementNS(SVG_NS_BLOCK, 'path')
          path.setAttribute('d', epubStrokePathBlock(pen.points))
          path.setAttribute('fill', 'none')
          path.setAttribute('stroke', rgbBlock(style.penColorKey))
          path.setAttribute('stroke-width', String(resolvePdfStrokeThicknessBlock(style.nib) * INK_PX_PER_NIB_BLOCK))
          path.setAttribute('stroke-linecap', 'round')
          path.setAttribute('stroke-linejoin', 'round')
          pen.wet.append(path)
        } else if (pen.tool === 'highlighter' && pen.band) {
          pen.wet.setAttribute('fill', rgbBlock(style.highlightColorKey))
          pen.wet.style.opacity = '0.35'
          for (const rect of Array.from(pen.band.getClientRects())) {
            if (rect.width < 0.5 || rect.height < 0.5) continue
            const box = document.createElementNS(SVG_NS_BLOCK, 'rect')
            box.setAttribute('x', String(rect.left))
            box.setAttribute('y', String(rect.top))
            box.setAttribute('width', String(rect.width))
            box.setAttribute('height', String(rect.height))
            pen.wet.append(box)
          }
        }
      })
    }

    const handleLoadBlock = (event: Event) => {
      const { doc, index } = (event as CustomEvent<{ doc: Document; index: number }>).detail
      let timer: number | null = null
      const sampleBlock = () => {
        timer = null
        const live = doc.getSelection()
        if (!live || live.isCollapsed || live.rangeCount === 0) {
          /* A touch on the bar may collapse the selection before its click. */
          if (Date.now() >= holdUntilRef.current && selectionDocRef.current === doc) {
            selectionDocRef.current = null
            setSelection(null)
          }
          return
        }
        if (penRef.current) return
        const range = live.getRangeAt(0)
        const rect = rangeRectInWindowBlock(range)
        const text = live.toString().replace(/\s+/g, ' ').trim()
        if (!rect || !text) return
        let cfi: string
        try {
          cfi = target.getCFI(index, range)
        } catch {
          return
        }
        selectionDocRef.current = doc
        setActiveMark(null)
        setSelection({ rect, cfi, text })
      }
      const onSelectionChange = () => {
        if (timer !== null) {
          window.clearTimeout(timer)
          timers.delete(timer)
        }
        timer = window.setTimeout(sampleBlock, SELECTION_SETTLE_MS_BLOCK)
        timers.add(timer)
      }

      /* A Pencil never scrolls, turns or selects. WebKit decides a touch is a
         scroll in its own touch pipeline before any pointer handler is asked,
         so the stylus touch is cancelled at touchstart (the PDF reader's
         lesson, reference/blocks/reading-marks-ink-and-position.md), and kept
         from the page-turn swipe listening on the same document. */
      const onTouch = (touchEvent: TouchEvent) => {
        if (!bound || !sessionRef.current || !isStylusTouchBlock(touchEvent)) return
        touchEvent.stopImmediatePropagation()
        if (touchEvent.cancelable) touchEvent.preventDefault()
      }
      /* Selection stays switched on (the caret hit-test needs it) and is
         refused here while the pen is down instead. */
      const onSelectStart = (selectEvent: Event) => {
        if (penRef.current) selectEvent.preventDefault()
      }

      const onPointerDown = (pointer: PointerEvent) => {
        if (!bound || pointer.pointerType !== 'pen' || !sessionRef.current) return
        pointer.preventDefault()
        const tool = getPenStyleRef.current().penTool
        const point = { x: pointer.clientX, y: pointer.clientY }
        ;(pointer.target as Element | null)?.setPointerCapture?.(pointer.pointerId)
        doc.getSelection()?.removeAllRanges()
        doc.documentElement.style.setProperty('-webkit-touch-callout', 'none')
        setSelection(null)
        setActiveMark(null)
        const pen: EpubPenStrokeBlock = {
          doc, index, tool, pointerId: pointer.pointerId, points: [point], band: null, wet: null, frame: null, erasedUpTo: 1,
        }
        penRef.current = pen
        if (tool === 'eraser') eraseAtBlock(doc, [point])
        else if (tool === 'highlighter') pen.band = extendEpubBandBlock(doc, null, [point])
        paintWetBlock(pen)
      }

      const onPointerMove = (pointer: PointerEvent) => {
        const pen = penRef.current
        if (!pen || pen.doc !== doc || pointer.pointerId !== pen.pointerId) return
        pointer.preventDefault()
        /* Coalesced samples recover what the browser batched into this
           frame; without them a fast stroke is visibly polygonal. */
        const coalesced = typeof pointer.getCoalescedEvents === 'function' ? pointer.getCoalescedEvents() : []
        const samples = (coalesced.length > 0 ? coalesced : [pointer]).map((sample) => ({ x: sample.clientX, y: sample.clientY }))
        pen.points.push(...samples)
        if (pen.tool === 'eraser') {
          eraseAtBlock(doc, pen.points.slice(pen.erasedUpTo - 1))
          pen.erasedUpTo = pen.points.length
          return
        }
        if (pen.tool === 'highlighter') {
          pen.band = extendEpubBandBlock(doc, pen.band, samples.filter((_, i) => i % 2 === 0 || i === samples.length - 1))
        }
        paintWetBlock(pen)
      }

      const onPointerUp = (pointer: PointerEvent) => {
        const pen = penRef.current
        if (!pen || pen.doc !== doc || pointer.pointerId !== pen.pointerId) return
        pointer.preventDefault()
        penRef.current = null
        doc.documentElement.style.removeProperty('-webkit-touch-callout')
        doc.getSelection()?.removeAllRanges()
        if (pen.frame !== null) window.cancelAnimationFrame(pen.frame)
        if (pointer.type !== 'pointercancel') {
          if (pen.tool === 'pen') commitInkBlock(doc, index, pen.points)
          else if (pen.tool === 'highlighter') commitPenHighlightBlock(index, pen.band)
        }
        /* The committed mark is drawn a frame or two later; dropping the wet
           copy now would blink. */
        const wet = pen.wet
        if (wet) window.requestAnimationFrame(() => window.requestAnimationFrame(() => wet.remove()))
      }

      /* Taps on marks, ahead of foliate's own click handler (see the header). */
      const onClick = (click: MouseEvent) => {
        if (!bound) return
        ownTapAtRef.current = performance.now()
        const id = hitTestBlock(doc, { x: click.clientX, y: click.clientY })
        if (!id) return
        const frame = doc.defaultView?.frameElement?.getBoundingClientRect()
        setSelection(null)
        setActiveMark({ id, x: (frame?.left ?? 0) + click.clientX, y: (frame?.top ?? 0) + click.clientY - 8 })
      }

      const touchTypes = ['touchstart', 'touchmove', 'touchend', 'touchcancel'] as const
      for (const type of touchTypes) doc.addEventListener(type, onTouch, { capture: true, passive: false })
      doc.addEventListener('selectionchange', onSelectionChange)
      doc.addEventListener('selectstart', onSelectStart)
      doc.addEventListener('pointerdown', onPointerDown)
      doc.addEventListener('pointermove', onPointerMove)
      doc.addEventListener('pointerup', onPointerUp)
      doc.addEventListener('pointercancel', onPointerUp)
      doc.addEventListener('click', onClick, true)
    }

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
      if (!byCfiRef.current.has(value) || !overlayerRef.current) return
      /* Called again by foliate on every reflow, with the new boxes. */
      draw((rectList) => {
        const rects = Array.from(rectList as ArrayLike<DOMRect>)
        if (doc) drawnRectsRef.current.set(value, { doc, rects })
        const group = document.createElementNS(SVG_NS_BLOCK, 'g')
        const entry = byCfiRef.current.get(value)
        if (!entry) return group
        if (entry.text) {
          group.append(overlayerRef.current!.highlight(rects, { color: rgbBlock(entry.text.color) }) as SVGElement)
        }
        const origin = inkOriginFromRectsBlock(rects)
        if (origin) for (const ink of entry.inks) drawInkBlock(group, ink.mark, origin)
        return group
      })
    }

    const handleShowBlock = (event: Event) => {
      /* A tap is already handled by this hook's own hit-test; only a call to
         foliate's showAnnotation gets here on its own. */
      if (performance.now() - ownTapAtRef.current < 400) return
      const { value, range } = (event as CustomEvent<{ value: string; range: Range }>).detail
      const entry = byCfiRef.current.get(value)
      const rect = rangeRectInWindowBlock(range)
      const id = entry?.text?.id ?? entry?.inks[0]?.id
      if (!id || !rect) return
      setSelection(null)
      setActiveMark({ id, x: rect.left + rect.width / 2, y: rect.top })
    }

    target.addEventListener('load', handleLoadBlock)
    target.addEventListener('create-overlay', handleCreateOverlayBlock)
    target.addEventListener('draw-annotation', handleDrawBlock)
    target.addEventListener('show-annotation', handleShowBlock)
    setView(target)
    return () => {
      target.removeEventListener('load', handleLoadBlock)
      target.removeEventListener('create-overlay', handleCreateOverlayBlock)
      target.removeEventListener('draw-annotation', handleDrawBlock)
      target.removeEventListener('show-annotation', handleShowBlock)
      bound = false
      for (const timer of timers) window.clearTimeout(timer)
      penRef.current = null
      lastInkRef.current = null
      setView((current) => (current === target ? null : current))
      setSelection(null)
      setActiveMark(null)
    }
  }, [enabled, mintMark])

  /* Keep what foliate draws in step with the store. */
  useEffect(() => {
    if (!view) return
    const wanted = new Map<string, EpubDrawEntryBlock>()
    const entryFor = (cfi: string) => {
      let entry = wanted.get(cfi)
      if (!entry) {
        entry = { text: null, inks: [], signature: '' }
        wanted.set(cfi, entry)
      }
      return entry
    }
    for (const live of marks) {
      const cfi = live.mark.loc.cfi
      if (!cfi) continue
      if (live.mark.kind === 'text') entryFor(cfi).text = { id: live.id, color: live.mark.color }
      else if (live.mark.kind === 'ink' && live.mark.strokes?.length) entryFor(cfi).inks.push(live)
    }
    for (const entry of wanted.values()) {
      entry.signature = [
        entry.text ? `${entry.text.id}:${entry.text.color}` : '',
        ...entry.inks.map(({ id, mark }) => `${id}:${mark.upd}:${mark.color}`),
      ].join('|')
    }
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

  const clearSelection = useCallback(() => {
    holdUntilRef.current = 0
    selectionDocRef.current?.getSelection()?.removeAllRanges()
    selectionDocRef.current = null
    setSelection(null)
  }, [])

  const holdSelection = useCallback(() => {
    holdUntilRef.current = Date.now() + SELECTION_HOLD_MS_BLOCK
  }, [])

  const highlight = useCallback((key: string) => {
    if (!session || !selection) return
    const now = Date.now()
    const place = getPlaceRef.current()
    session.put(mintMark(now), {
      kind: 'text',
      style: 'highlight',
      at: now,
      upd: now,
      quote: selection.text,
      loc: { cfi: selection.cfi },
      pos: Number(place.fraction.toFixed(5)),
      ...(place.chapter ? { where: place.chapter } : {}),
      color: key,
      origin: 'app',
      del: 0,
    })
    rememberColor(key)
    clearSelection()
  }, [clearSelection, mintMark, rememberColor, selection, session])

  const updateMark = useCallback((id: string, patch: Partial<ReadingMarkBlock>) => {
    const current = session?.get(id)
    if (session && current && current.del === 0) session.put(id, { ...current, ...patch })
  }, [session])

  const removeMark = useCallback((id: string) => {
    session?.remove(id)
    setActiveMark(null)
  }, [session])

  /* Takes back the newest mark made in this sitting that is still there. */
  const undoLastMark = useCallback((): boolean => {
    const made = madeHereRef.current
    while (made.length > 0) {
      const id = made.pop()!
      if (session?.get(id)?.del !== 0) continue
      removeMark(id)
      return true
    }
    return false
  }, [removeMark, session])

  /** The page turned: bars pinned to the screen now point at nothing. */
  const dismiss = useCallback(() => {
    // Writing a note on the mark (a textarea, or the InlineEditorBlock's
    // contenteditable) keeps the bar open through a page turn.
    const active = document.activeElement
    if (active instanceof HTMLTextAreaElement || (active instanceof HTMLElement && active.isContentEditable)) return
    setActiveMark(null)
    if (Date.now() >= holdUntilRef.current) setSelection(null)
  }, [])

  const closeActiveMark = useCallback(() => setActiveMark(null), [])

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
    canUndo: marks.some((entry) => madeHereRef.current.includes(entry.id)),
    clearSelection,
    holdSelection,
    closeActiveMark,
    dismiss,
  }
}
