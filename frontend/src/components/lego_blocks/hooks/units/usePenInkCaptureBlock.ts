import { useCallback, useRef } from 'react'
import {
  screenPointToPdfBlock,
  simplifyStrokeBlock,
  type PdfPageGeometryBlock,
  type PointBlock,
} from '@/services/lego_blocks/units/pdfAnnotationGeometryBlock'

const SIMPLIFY_TOLERANCE_CSS_PX_BLOCK = 0.33

/* Pen capture for a PDF page, as handler props to spread on the page element.

   **A pen touching the page is unambiguous intent, so there is no draw mode.**
   Nothing else in a reader wants a stylus drag: a finger scrolls, a mouse
   selects, and a Pencil draws. Making the reader tap a button first means
   putting the Pencil down to enable the Pencil, which is the interaction this
   viewer exists to avoid.

   The handlers live on the page container rather than on the annotation SVG on
   purpose. An overlay with `pointer-events: auto` sits above the text layer and
   swallows text selection, and CSS cannot discriminate by pointer type. Binding
   here lets a pen event be claimed and every other pointer fall through to the
   text layer untouched.

   Strokes accumulate in a ref and paint through a caller-supplied callback, so
   a 120Hz pen is never throttled to React's render rate. */
export function usePenInkCaptureBlock(params: {
  geometry: PdfPageGeometryBlock | undefined
  enabled: boolean
  /** 'highlighter' collects the text under the stroke instead of drawing it;
   *  'eraser' draws nothing and reports where the nib has been. */
  tool?: 'pen' | 'highlighter' | 'eraser'
  onPaint: (strokePdfPoints: readonly PointBlock[]) => void
  /** `quote` is the text the stroke marks (an underline, a loop around a
   *  phrase), or '' for free ink. The stroke itself is always kept as drawn. */
  onCommit: (strokePdfPoints: PointBlock[], quote: string) => void
  /** Client-space rects of the text the stroke passed over. */
  onCommitHighlight?: (rects: DOMRect[], text: string) => void
  /** The band the highlighter has covered so far, in client rects, while the
   *  pen is still down. Called with [] to clear it. */
  onPaintHighlight?: (rects: DOMRect[]) => void
  /** The eraser's path since the last call, in PDF space, and where the nib
   *  is now in client space. Called with ([], null) when the pen lifts. */
  onErase?: (pdfPoints: PointBlock[], client: PointBlock | null) => void
}) {
  const { geometry, enabled, tool = 'pen', onPaint, onCommit, onCommitHighlight, onPaintHighlight, onErase } = params
  const erasedUpToRef = useRef(0)
  /* The highlighter's running answer to "which text has the nib crossed".
     Kept across pointer events so each one only hit-tests its own samples. */
  const trailNodesRef = useRef<TrailNodeBlock[]>([])
  const trailDoneRef = useRef(0)
  const bandFrameRef = useRef<number | null>(null)
  /* Client-space samples, kept alongside the PDF-space ones because the
     highlighter hit-tests the DOM and the DOM speaks client coordinates. */
  const clientTrailRef = useRef<PointBlock[]>([])
  const strokeRef = useRef<PointBlock[]>([])
  const drawingRef = useRef(false)
  const suppressedElementRef = useRef<HTMLElement | null>(null)

  /* iOS starts a text selection from a pen drag despite `preventDefault` on the
     pointer event: WebKit drives selection and the long-press callout from its
     own touch handling, which does not consult the pointer event's default.
     Writing a word therefore also selected the text under it and raised the
     Copy / Look Up / Translate bar.

     The styles are written imperatively rather than through React state because
     a re-render is a frame late and the selection has already begun by then.
     They are scoped to the page element and lifted the moment the stroke ends,
     so a finger can still select normally. */
  const suppressSelectionBlock = (element: HTMLElement) => {
    suppressedElementRef.current = element
    element.style.userSelect = 'none'
    element.style.webkitUserSelect = 'none'
    element.style.setProperty('-webkit-touch-callout', 'none')
    element.style.touchAction = 'none'
  }

  const restoreSelectionBlock = () => {
    const element = suppressedElementRef.current
    if (!element) return
    suppressedElementRef.current = null
    element.style.userSelect = ''
    element.style.webkitUserSelect = ''
    element.style.removeProperty('-webkit-touch-callout')
    element.style.touchAction = ''
  }

  const readPdfPointBlock = useCallback((
    clientX: number,
    clientY: number,
    element: Element,
  ): PointBlock | null => {
    if (!geometry) return null
    const rect = element.getBoundingClientRect()
    return screenPointToPdfBlock({ x: clientX - rect.left, y: clientY - rect.top }, geometry)
  }, [geometry])

  const onPointerDown = useCallback((event: React.PointerEvent<HTMLElement>) => {
    if (!enabled || !geometry) return
    /* The whole rule, in one line. */
    if (event.pointerType !== 'pen') return

    const point = readPdfPointBlock(event.clientX, event.clientY, event.currentTarget)
    if (!point) return

    /* Claim the gesture. `preventDefault` alone is not enough on iOS — see
       suppressSelectionBlock. */
    event.preventDefault()
    suppressSelectionBlock(event.currentTarget)
    event.currentTarget.setPointerCapture?.(event.pointerId)

    /* A selection may already exist from a previous gesture; leaving it up
       means the highlight bar hovers over the page while you are writing. */
    const selection = window.getSelection()
    if (selection && !selection.isCollapsed) selection.removeAllRanges()

    drawingRef.current = true
    strokeRef.current = [point]
    clientTrailRef.current = [{ x: event.clientX, y: event.clientY }]
    trailNodesRef.current = []
    trailDoneRef.current = 0
    erasedUpToRef.current = 0
    if (tool === 'eraser') {
      erasedUpToRef.current = 1
      onErase?.([point], { x: event.clientX, y: event.clientY })
      return
    }
    onPaint(strokeRef.current)
  }, [enabled, geometry, onErase, onPaint, readPdfPointBlock, tool])

  const onPointerMove = useCallback((event: React.PointerEvent<HTMLElement>) => {
    if (!drawingRef.current) return
    event.preventDefault()

    /* Coalesced events recover the samples the browser batched into this
       frame; without them a fast stroke is visibly polygonal. */
    const native = event.nativeEvent
    const coalesced = typeof native.getCoalescedEvents === 'function'
      ? native.getCoalescedEvents()
      : []
    /* An empty list is a real answer, not just a missing API: a browser may
       report no coalesced samples for an event, and the event itself is then
       the only sample there is. Treating empty as "nothing moved" drops it. */
    const samples = coalesced.length > 0 ? coalesced : [native]

    for (const sample of samples) {
      const point = readPdfPointBlock(sample.clientX, sample.clientY, event.currentTarget)
      if (point) strokeRef.current.push(point)
      clientTrailRef.current.push({ x: sample.clientX, y: sample.clientY })
    }
    if (tool === 'pen') {
      onPaint(strokeRef.current)
      return
    }
    if (tool === 'eraser') {
      const fresh = strokeRef.current.slice(erasedUpToRef.current)
      erasedUpToRef.current = strokeRef.current.length
      const trail = clientTrailRef.current
      onErase?.(fresh, trail[trail.length - 1] ?? null)
      return
    }
    /* The highlighter never shows the path of the nib — a line that then
       settles into a highlight is not what a marker does. It shows the band
       itself, growing over the words as the nib crosses them. Showing nothing
       until the pen lifted (as this did at first) left the reader dragging
       blind, with no idea what they were about to mark.

       Painted once per frame, not once per sample: the band only changes when
       the nib reaches a new character. */
    if (!onPaintHighlight || bandFrameRef.current !== null) return
    const container = event.currentTarget
    bandFrameRef.current = requestAnimationFrame(() => {
      bandFrameRef.current = null
      if (!drawingRef.current) return
      trailDoneRef.current = accumulateTrailNodesBlock(
        clientTrailRef.current, trailDoneRef.current, container, trailNodesRef.current)
      onPaintHighlight(resolveTrailNodesBlock(trailNodesRef.current, container.ownerDocument).rects)
    })
  }, [onErase, onPaint, onPaintHighlight, readPdfPointBlock, tool])

  const onPointerUp = useCallback((event: React.PointerEvent<HTMLElement>) => {
    if (!drawingRef.current) return
    drawingRef.current = false
    event.preventDefault()
    restoreSelectionBlock()

    if (tool === 'eraser') {
      strokeRef.current = []
      clientTrailRef.current = []
      onErase?.([], null)
      return
    }

    /* A third of a CSS pixel, in PDF units at the current zoom: nothing the
       reader could see is dropped, however far in they are writing. */
    const points = simplifyStrokeBlock(
      strokeRef.current,
      geometry ? SIMPLIFY_TOLERANCE_CSS_PX_BLOCK / geometry.scale : undefined,
    )
    const trail = clientTrailRef.current
    strokeRef.current = []
    clientTrailRef.current = []
    onPaint(strokeRef.current)

    if (tool === 'highlighter') {
      if (bandFrameRef.current !== null) {
        cancelAnimationFrame(bandFrameRef.current)
        bandFrameRef.current = null
      }
      /* Finished from the same running state the preview was drawn from, so
         what is committed is what was on screen when the pen lifted. */
      accumulateTrailNodesBlock(trail, trailDoneRef.current, event.currentTarget, trailNodesRef.current)
      const { rects, text } = resolveTrailNodesBlock(trailNodesRef.current, event.currentTarget.ownerDocument)
      trailNodesRef.current = []
      trailDoneRef.current = 0
      if (rects.length > 0) onCommitHighlight?.(rects, text)
      if (onPaintHighlight) {
        /* The committed mark is drawn by React a frame later. Clearing the
           preview now would blink; two frames on, the mark is under it. */
        if (rects.length === 0) onPaintHighlight([])
        else requestAnimationFrame(() => requestAnimationFrame(() => onPaintHighlight([])))
      }
      return
    }

    /* A tap is not a stroke, and would serialize as a degenerate InkList. */
    if (points.length >= 2) onCommit(points, quoteMarkedByStrokeBlock(trail, event.currentTarget))
  }, [geometry, onCommit, onCommitHighlight, onErase, onPaint, onPaintHighlight, tool])

  return { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp }
}

/* The words a pen stroke was drawn on, or '' when it is free ink.

   In a PDF the stroke is never replaced by this — it stays exactly as drawn —
   so a wrong guess costs nothing visible. What a right guess buys is that a
   hand-drawn underline can be searched for and shown in review with its
   sentence, like any highlight (docs/contracts/HIGHLIGHTS.md, "Ink").

   Two shapes are read as marking words: a flat stroke (an underline, read from
   the line just above it) and a closed loop no taller than a couple of lines
   (read along its middle). Everything else is a margin note or a drawing. */
function quoteMarkedByStrokeBlock(trail: readonly PointBlock[], container: HTMLElement): string {
  if (trail.length < 2) return ''
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const point of trail) {
    minX = Math.min(minX, point.x); maxX = Math.max(maxX, point.x)
    minY = Math.min(minY, point.y); maxY = Math.max(maxY, point.y)
  }
  const width = maxX - minX
  const height = maxY - minY
  if (width < 24) return ''

  if (height <= 14) {
    const lifted = trail.map((point) => ({ x: point.x, y: point.y - 9 }))
    return collectTextUnderTrailBlock(lifted, container).text
  }

  const first = trail[0]
  const last = trail[trail.length - 1]
  const closed = Math.hypot(first.x - last.x, first.y - last.y) < Math.max(width, height) * 0.3
  if (closed && height <= 80) {
    const middle: PointBlock[] = []
    const y = (minY + maxY) / 2
    for (let x = minX + 3; x <= maxX - 3; x += 3) middle.push({ x, y })
    return collectTextUnderTrailBlock(middle, container).text
  }
  return ''
}

interface TrailNodeBlock {
  node: Node
  min: number
  max: number
}

/* The character under a point: which text node, and which character in it.

   Hit-tests the rendered text layer directly rather than asking the browser
   for a caret position. `caretRangeFromPoint` answers in terms of *selection*,
   and while the pen is down selection is switched off on the page (see
   suppressSelectionBlock) — so it could only be trusted after the stroke had
   ended, which is exactly why the highlighter used to show nothing until the
   pen lifted. Element hit-testing and range measurement do not care whether
   text is selectable.

   A pdf.js text-layer span is one run on one line, so the character is found
   by bisecting on the right edge of a growing range. */
function charAtPointBlock(
  doc: Document,
  container: HTMLElement,
  x: number,
  y: number,
): { node: Node; offset: number } | null {
  /* A nib riding just above or below the letters still means that line. */
  for (const dy of [0, -5, 5, -10, 10]) {
    for (const element of doc.elementsFromPoint(x, y + dy)) {
      if (!container.contains(element) || element.childNodes.length !== 1) continue
      const node = element.firstChild
      if (!node || node.nodeType !== Node.TEXT_NODE) continue
      const length = node.textContent?.length ?? 0
      if (length === 0) continue
      const range = doc.createRange()
      let low = 0
      let high = length - 1
      while (low < high) {
        const middle = (low + high) >> 1
        range.setStart(node, 0)
        range.setEnd(node, middle + 1)
        if (range.getBoundingClientRect().right >= x) high = middle
        else low = middle + 1
      }
      return { node, offset: low }
    }
  }
  return null
}

/* Fold the samples from `from` onward into `nodes`. Returns the index to
   resume from. Sampling is coarse on purpose: a stroke has far more points
   than there are characters under it. */
function accumulateTrailNodesBlock(
  trail: readonly PointBlock[],
  from: number,
  container: HTMLElement,
  nodes: TrailNodeBlock[],
): number {
  const STEP = 3
  const doc = container.ownerDocument
  let index = from
  for (; index < trail.length; index += STEP) {
    const hit = charAtPointBlock(doc, container, trail[index].x, trail[index].y)
    if (!hit) continue
    const existing = nodes.find((entry) => entry.node === hit.node)
    if (existing) {
      existing.min = Math.min(existing.min, hit.offset)
      existing.max = Math.max(existing.max, hit.offset)
    } else {
      nodes.push({ node: hit.node, min: hit.offset, max: hit.offset })
    }
  }
  return index
}

function resolveTrailNodesBlock(
  nodes: readonly TrailNodeBlock[],
  doc: Document,
): { rects: DOMRect[]; text: string } {
  const rects: DOMRect[] = []
  const parts: string[] = []
  for (const entry of nodes) {
    const length = entry.node.textContent?.length ?? 0
    const start = Math.max(0, Math.min(entry.min, length))
    const end = Math.max(0, Math.min(entry.max + 1, length))
    if (end <= start) continue
    const range = doc.createRange()
    range.setStart(entry.node, start)
    range.setEnd(entry.node, end)
    for (const rect of Array.from(range.getClientRects())) {
      if (rect.width > 0.5 && rect.height > 0.5) rects.push(rect)
    }
    parts.push(range.toString())
  }
  return { rects, text: parts.join(' ').replace(/\s+/g, ' ').trim() }
}

/* Which text a whole trail passed over: a band over whole runs of characters,
   level with the line, rather than a wobbling trace of the nib. */
function collectTextUnderTrailBlock(
  trail: readonly PointBlock[],
  container: HTMLElement,
): { rects: DOMRect[]; text: string } {
  const nodes: TrailNodeBlock[] = []
  accumulateTrailNodesBlock(trail, 0, container, nodes)
  return resolveTrailNodesBlock(nodes, container.ownerDocument)
}
