/* Apple Pencil on an EPUB page: the geometry, in one section document's terms.

   A book section is an iframe document, and every coordinate here is that
   document's client space — the same space foliate's overlayer draws in, so a
   point the Pencil touched is a point an annotation can be drawn at with no
   conversion.

   Reflowing text has no fixed place for ink (docs/contracts/HIGHLIGHTS.md,
   "Ink"), so a stroke is kept relative to the block it was written beside: its
   points are thousandths of that block's width, measured from the block's
   top-left. A change of font or window width moves and scales the note with
   its paragraph rather than leaving it over whatever text reflowed under it.

   Characters are found with the browser's caret hit-test rather than by
   measuring text runs: a book paragraph is one text node that wraps over many
   lines and, paged, over several columns, so its character positions are not
   in one reading order along x and y. The caret hit-test stays reliable because
   the page keeps `user-select` on while the pen is down; selection is refused
   through `selectstart` instead (see epubPenBlock). */

export interface EpubPointBlock {
  x: number
  y: number
}

export interface EpubCaretBlock {
  node: Node
  offset: number
}

/** Ink is stored in thousandths of the anchor block's width. */
export const EPUB_INK_SCALE_BLOCK = 1000

/** The block elements ink may be anchored beside, most specific first. */
const ANCHOR_SELECTOR_BLOCK = 'p,li,h1,h2,h3,h4,h5,h6,blockquote,pre,figure,figcaption,dt,dd,td,th,caption'

type CaretDocBlock = Document & {
  caretRangeFromPoint?: (x: number, y: number) => Range | null
  caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null
}

/** The caret nearest a point, when it falls in text. */
export function epubCaretAtPointBlock(doc: Document, x: number, y: number): EpubCaretBlock | null {
  const caretDoc = doc as CaretDocBlock
  let node: Node | null = null
  let offset = 0
  if (typeof caretDoc.caretRangeFromPoint === 'function') {
    const range = caretDoc.caretRangeFromPoint(x, y)
    if (range) { node = range.startContainer; offset = range.startOffset }
  } else if (typeof caretDoc.caretPositionFromPoint === 'function') {
    const position = caretDoc.caretPositionFromPoint(x, y)
    if (position) { node = position.offsetNode; offset = position.offset }
  }
  if (!node || node.nodeType !== Node.TEXT_NODE) return null
  return { node, offset }
}

/** Grow `band` (a range in `doc`) to cover the caret under each point. */
export function extendEpubBandBlock(
  doc: Document,
  band: Range | null,
  points: readonly EpubPointBlock[],
): Range | null {
  let next = band
  for (const point of points) {
    const caret = epubCaretAtPointBlock(doc, point.x, point.y)
    if (!caret) continue
    if (!next) {
      next = doc.createRange()
      next.setStart(caret.node, caret.offset)
      next.setEnd(caret.node, caret.offset)
      continue
    }
    try {
      const side = next.comparePoint(caret.node, caret.offset)
      if (side < 0) next.setStart(caret.node, caret.offset)
      else if (side > 0) next.setEnd(caret.node, caret.offset)
    } catch {
      /* A node from another document, or one detached mid-stroke. */
    }
  }
  return next
}

const WORD_CHAR_BLOCK = /[\p{L}\p{N}'’-]/u

/** A marker pass means whole words: a band that stops mid-word is widened to
 *  the word's edges. Returns a new range; null when nothing is left. */
export function expandEpubRangeToWordsBlock(range: Range): Range | null {
  const out = range.cloneRange()
  const start = out.startContainer
  if (start.nodeType === Node.TEXT_NODE) {
    const text = start.textContent ?? ''
    let offset = out.startOffset
    while (offset > 0 && WORD_CHAR_BLOCK.test(text[offset - 1])) offset -= 1
    out.setStart(start, offset)
  }
  const end = out.endContainer
  if (end.nodeType === Node.TEXT_NODE) {
    const text = end.textContent ?? ''
    let offset = out.endOffset
    while (offset < text.length && WORD_CHAR_BLOCK.test(text[offset])) offset += 1
    out.setEnd(end, offset)
  }
  return out.toString().trim() ? out : null
}

/** The same words, from a letter to a letter. A selection may begin or end between two elements (all of a
 *  chapter, or dragged past its last line), a place foliate's addresses cannot name (epubInkCfiBlock). */
export function epubRangeOnLettersBlock(range: Range): Range {
  const { startContainer, startOffset, endContainer, endOffset, commonAncestorContainer: root } = range
  if (range.collapsed || (startContainer.nodeType === Node.TEXT_NODE && endContainer.nodeType === Node.TEXT_NODE)) return range
  const texts = root.ownerDocument!.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  let first: Text | null = null
  let last: Text | null = null
  for (let text = texts.nextNode() as Text | null; text; text = texts.nextNode() as Text | null) {
    if (!text.data.trim() || !range.intersectsNode(text)) continue
    if ((text === endContainer && endOffset === 0) || (text === startContainer && startOffset === text.length)) continue
    first ??= text
    last = text
  }
  if (!first || !last) return range
  const out = range.cloneRange()
  out.setStart(first, first === startContainer ? startOffset : 0)
  out.setEnd(last, last === endContainer ? endOffset : last.length)
  return out
}

export function epubRangeTextBlock(range: Range): string {
  return range.toString().replace(/\s+/g, ' ').trim()
}

function boxOfBlock(points: readonly EpubPointBlock[]) {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const point of points) {
    minX = Math.min(minX, point.x); maxX = Math.max(maxX, point.x)
    minY = Math.min(minY, point.y); maxY = Math.max(maxY, point.y)
  }
  return { minX, minY, maxX, maxY }
}

/* The words a pen stroke was drawn on, or '' when it is free ink. Two shapes
   mark words: a flat stroke (an underline, read from the line just above it)
   and a closed loop no taller than a couple of lines (read along its middle).
   The same reading as the PDF reader's (usePenInkCaptureBlock). */
export function epubWordsMarkedByStrokeBlock(doc: Document, trail: readonly EpubPointBlock[]): string {
  if (trail.length < 2) return ''
  const { minX, minY, maxX, maxY } = boxOfBlock(trail)
  const width = maxX - minX
  const height = maxY - minY
  if (width < 24) return ''
  let probe: EpubPointBlock[] | null = null
  if (height <= 14) {
    probe = trail.map((point) => ({ x: point.x, y: point.y - 9 }))
  } else {
    const first = trail[0]
    const last = trail[trail.length - 1]
    const closed = Math.hypot(first.x - last.x, first.y - last.y) < Math.max(width, height) * 0.3
    if (closed && height <= 80) {
      probe = []
      const y = (minY + maxY) / 2
      for (let x = minX + 3; x <= maxX - 3; x += 6) probe.push({ x, y })
    }
  }
  if (!probe) return ''
  /* Sampled, not every point: a stroke has far more points than letters. */
  const sampled = probe.filter((_, index) => index % 3 === 0 || index === probe!.length - 1)
  const band = extendEpubBandBlock(doc, null, sampled)
  const words = band ? expandEpubRangeToWordsBlock(band) : null
  return words ? epubRangeTextBlock(words) : ''
}

/** Where a block starts and how wide it is: its first box, which is its first
 *  line on a paged book whose paragraph runs on to the next page. */
export function epubBlockOriginBlock(element: Element): { left: number; top: number; width: number } | null {
  const root = element.ownerDocument.documentElement
  const first = element.getClientRects()[0]
  /* The body is what ink is beside where a page has no block, and it may have no box: then the page itself. */
  if (!first || first.width < 1) return element.parentElement === root ? epubBlockOriginBlock(root) : null
  return { left: first.left, top: first.top, width: first.width }
}

/** The blocks inside `root` that ink may be beside. */
export function epubInkBlocksInBlock(root: ParentNode): Element[] {
  const blocks = Array.from(root.querySelectorAll(ANCHOR_SELECTOR_BLOCK))
  return blocks.length > 0 ? blocks : Array.from(root.querySelectorAll('div'))
}

/** How a block begins, which is what the ink beside it keeps of its words. */
export function epubBlockWordsBlock(block: Element, letters = 200): string {
  return (block.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, letters)
}

/** The block a stroke belongs beside: the one whose first box is nearest the
 *  stroke's middle. A margin note beside a paragraph lands on that paragraph. */
export function epubAnchorBlockForStrokeBlock(doc: Document, trail: readonly EpubPointBlock[]): Element | null {
  const { minX, minY, maxX, maxY } = boxOfBlock(trail)
  if (!Number.isFinite(minX)) return null
  const cx = (minX + maxX) / 2
  const cy = (minY + maxY) / 2
  let best: { element: Element; distance: number; area: number } | null = null
  for (const element of epubInkBlocksInBlock(doc)) {
    const box = element.getClientRects()[0]
    if (!box || box.width < 1 || box.height < 1) continue
    const dx = cx < box.left ? box.left - cx : cx > box.right ? cx - box.right : 0
    const dy = cy < box.top ? box.top - cy : cy > box.bottom ? cy - box.bottom : 0
    const distance = Math.hypot(dx, dy)
    const area = box.width * box.height
    /* Ties (the stroke is inside nested blocks) go to the smaller block. */
    if (!best || distance < best.distance - 0.5 || (Math.abs(distance - best.distance) <= 0.5 && area < best.area)) {
      best = { element, distance, area }
    }
  }
  return best?.element ?? doc.body
}

/** Page points to block-relative units, and back. */
export function toEpubInkUnitsBlock(
  points: readonly EpubPointBlock[],
  origin: { left: number; top: number; width: number },
): EpubPointBlock[] {
  const scale = EPUB_INK_SCALE_BLOCK / origin.width
  return points.map((point) => ({ x: (point.x - origin.left) * scale, y: (point.y - origin.top) * scale }))
}

export function fromEpubInkUnitsBlock(
  points: readonly EpubPointBlock[],
  origin: { left: number; top: number; width: number },
): EpubPointBlock[] {
  const scale = origin.width / EPUB_INK_SCALE_BLOCK
  return points.map((point) => ({ x: origin.left + point.x * scale, y: origin.top + point.y * scale }))
}

export function epubPointToSegmentBlock(point: EpubPointBlock, a: EpubPointBlock, b: EpubPointBlock): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const length = dx * dx + dy * dy
  const t = length === 0 ? 0 : Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / length))
  return Math.hypot(point.x - (a.x + t * dx), point.y - (a.y + t * dy))
}

/** An SVG path's `d` for one stroke. */
export function epubStrokePathBlock(points: readonly EpubPointBlock[]): string {
  return points.map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x.toFixed(1)} ${point.y.toFixed(1)}`).join(' ')
}
