import {
  resolveReadingMarkRgbOrch,
  type LiveReadingMarkBlock,
  type ReadingMarkBlock,
} from '@/services/orchestrators/readingMarksOrch'
import { READING_MARK_STROKE_UNIT_BLOCK, unpackReadingMarkStrokeBlock } from '@/services/lego_blocks/units/readingMarkBlock'
import {
  EPUB_INK_SCALE_BLOCK,
  epubBlockOriginBlock,
  epubBlockWordsBlock,
  epubInkBlocksInBlock,
  epubRangeOnLettersBlock,
  epubStrokePathBlock,
  fromEpubInkUnitsBlock,
  type EpubPointBlock,
} from '@/components/lego_blocks/units/epubPencilGeometryBlock'

// What a book's marks look like, and the parts of foliate they are drawn with.
// foliate's overlayer sits over each section and scrolls with its pages; it
// asks for the drawing at one CFI at a time and hands over the boxes that the
// CFI's range has now.

const SVG_NS_BLOCK = 'http://www.w3.org/2000/svg'

/** One section's content, as foliate's renderer lists it. */
interface EpubRenderedSectionBlock {
  doc: Document
  index: number
  overlayer?: { element: SVGElement }
}

/** The parts of foliate's view the marks use. */
export interface EpubMarkViewBlock extends EventTarget {
  addAnnotation(annotation: { value: string }): Promise<unknown>
  deleteAnnotation(annotation: { value: string }): Promise<unknown>
  getCFI(index: number, range: Range): string
  renderer?: { getContents?: () => EpubRenderedSectionBlock[] }
}

export interface EpubOverlayerBlock {
  highlight: (rects: unknown, options?: { color?: string }) => unknown
}

/** What is drawn at one CFI: a highlight, the ink written beside that block,
    or (rarely: a highlight of exactly one whole block) both. */
export interface EpubDrawEntryBlock {
  text: { id: string; color: string } | null
  inks: LiveReadingMarkBlock[]
  /** Changes whenever what is drawn here would. */
  signature: string
}

export interface EpubInkOriginBlock { left: number; top: number; width: number }

/** The CFI of a range of words, or null where foliate cannot give one. */
export function epubCfiBlock(view: EpubMarkViewBlock, index: number, range: Range): string | null {
  try {
    return view.getCFI(index, epubRangeOnLettersBlock(range))
  } catch {
    return null
  }
}

/** The address of the block ink is written beside: the block itself, and not a range around it. foliate's
    addresses name the place in a text but not the place among an element's children, so a range around a
    paragraph came out as its parent, from its start to its start, with nothing in it. */
export function epubInkCfiBlock(view: EpubMarkViewBlock, index: number, block: Element): string | null {
  const range = block.ownerDocument.createRange()
  range.selectNodeContents(block)
  range.collapse(true)
  return epubCfiBlock(view, index, range)
}

/* The comma of a range's address; one inside an id is written ^, */
const isRangeCfiBlock = (cfi: string) => cfi.replace(/\^./g, '').includes(',')

/** The block ink was written beside, in the section as it is now. `range` is what foliate makes of its address.
    Ink from before 26 Dec 2026 has a range for an address, which leads only to the block's parent: there the
    block is known by its words. Null when no block has them, or more than one. */
export function epubInkBlockBlock(range: Range, mark: ReadingMarkBlock): Element | null {
  const at = range.startContainer
  const element = at.nodeType === Node.ELEMENT_NODE ? at as Element : at.parentElement
  if (!element || !isRangeCfiBlock(mark.loc.cfi ?? '')) return element
  const words = mark.loc.block
  if (words === undefined) return null
  const same = epubInkBlocksInBlock(element).filter((block) => block.parentElement === element && epubBlockWordsBlock(block) === words)
  return same.length === 1 ? same[0] : null
}

/** Ink that another text size or page width would put above or below its page, where nothing is drawn: it goes
    on with its block to the next page as far as the block does, and is then kept at the page's edge. Ink that is
    on its page stays exactly where it is. `boxes` are the block's, one for each page it is on. */
export function epubInkOnPageBlock(
  mark: ReadingMarkBlock,
  origin: EpubInkOriginBlock,
  boxes: readonly DOMRect[],
  pageHeight: number,
): EpubInkOriginBlock {
  const ys = epubInkStrokesInPageBlock(mark, origin).flat().map(({ y }) => y)
  if (ys.length === 0) return origin
  let [top, bottom] = [Math.min(...ys), Math.max(...ys)]
  const { left, width } = origin
  let [right, down] = [0, 0]
  for (let page = 0; page + 1 < boxes.length && (top + bottom) / 2 > pageHeight; page += 1) {
    const step = boxes[page + 1].top - boxes[page].bottom
    right += boxes[page + 1].left - boxes[page].left
    down += step
    top += step
    bottom += step
  }
  const middle = (top + bottom) / 2
  if (middle > pageHeight) down -= bottom - pageHeight
  else if (middle < 0) down -= top
  return { left: left + right, top: origin.top + down, width }
}

/** Where the ink of a CFI is drawn from, by mark. One whose block is not found is not in it. */
export function epubInkOriginsBlock(entry: EpubDrawEntryBlock | undefined, range: Range): Map<string, EpubInkOriginBlock> {
  const origins = new Map<string, EpubInkOriginBlock>()
  for (const { id, mark } of entry?.inks ?? []) {
    const block = epubInkBlockBlock(range, mark)
    const origin = block && epubBlockOriginBlock(block)
    if (origin) origins.set(id, epubInkOnPageBlock(mark, origin, Array.from(block.getClientRects()), block.ownerDocument.defaultView?.innerHeight ?? Infinity))
  }
  return origins
}

/** The overlay foliate has over a section now. */
export function epubSectionOverlayBlock(view: EpubMarkViewBlock, doc: Document): SVGElement | null {
  return view.renderer?.getContents?.().find((content) => content.doc === doc)?.overlayer?.element ?? null
}

/** A range inside a book iframe, as a rect in this window. */
export function epubRangeRectInWindowBlock(range: Range): DOMRect | null {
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

export function epubMarkRgbBlock(color: string): string {
  const [r, g, b] = resolveReadingMarkRgbOrch(color)
  return `rgb(${r} ${g} ${b})`
}

export function epubInkStrokesInPageBlock(mark: ReadingMarkBlock, origin: EpubInkOriginBlock): EpubPointBlock[][] {
  return (mark.strokes ?? []).map((stroke) =>
    fromEpubInkUnitsBlock(unpackReadingMarkStrokeBlock(stroke, mark.dims ?? 2, mark.unit ?? READING_MARK_STROKE_UNIT_BLOCK), origin))
}

/** An empty group in a section's overlay. */
export function epubSvgGroupBlock(): SVGElement {
  return document.createElementNS(SVG_NS_BLOCK, 'g')
}

/** One stroke of the pen, wet or dry. */
export function epubStrokeElementBlock(stroke: readonly EpubPointBlock[], color: string, width: number): SVGElement {
  const path = document.createElementNS(SVG_NS_BLOCK, 'path')
  path.setAttribute('d', epubStrokePathBlock(stroke))
  path.setAttribute('fill', 'none')
  path.setAttribute('stroke', epubMarkRgbBlock(color))
  path.setAttribute('stroke-width', String(width))
  path.setAttribute('stroke-linecap', 'round')
  path.setAttribute('stroke-linejoin', 'round')
  return path
}

/** The band under the highlighter while the pen is down. */
export function epubBandElementsBlock(band: Range): SVGElement[] {
  return Array.from(band.getClientRects())
    .filter((rect) => rect.width >= 0.5 && rect.height >= 0.5)
    .map((rect) => {
      const box = document.createElementNS(SVG_NS_BLOCK, 'rect')
      box.setAttribute('x', String(rect.left))
      box.setAttribute('y', String(rect.top))
      box.setAttribute('width', String(rect.width))
      box.setAttribute('height', String(rect.height))
      return box
    })
}

/** Everything at one CFI, over the boxes it has now. */
export function drawEpubMarksBlock(
  entry: EpubDrawEntryBlock | undefined,
  rects: DOMRect[],
  origins: ReadonlyMap<string, EpubInkOriginBlock>,
  overlayer: EpubOverlayerBlock,
): SVGElement {
  const group = epubSvgGroupBlock()
  if (!entry) return group
  if (entry.text) group.append(overlayer.highlight(rects, { color: epubMarkRgbBlock(entry.text.color) }) as SVGElement)
  for (const { id, mark } of entry.inks) {
    const origin = origins.get(id)
    if (!origin) continue
    const width = Math.max(0.75, (mark.width ?? 3) * (origin.width / EPUB_INK_SCALE_BLOCK))
    for (const stroke of epubInkStrokesInPageBlock(mark, origin)) group.append(epubStrokeElementBlock(stroke, mark.color, width))
  }
  return group
}

/** The store's marks, by the CFI each is drawn at. */
export function epubDrawEntriesBlock(marks: readonly LiveReadingMarkBlock[]): Map<string, EpubDrawEntryBlock> {
  const entries = new Map<string, EpubDrawEntryBlock>()
  const entryFor = (cfi: string) => {
    let entry = entries.get(cfi)
    if (!entry) {
      entry = { text: null, inks: [], signature: '' }
      entries.set(cfi, entry)
    }
    return entry
  }
  for (const live of marks) {
    const cfi = live.mark.loc.cfi
    if (!cfi) continue
    if (live.mark.kind === 'text') entryFor(cfi).text = { id: live.id, color: live.mark.color }
    else if (live.mark.kind === 'ink' && live.mark.strokes?.length) entryFor(cfi).inks.push(live)
  }
  for (const entry of entries.values()) {
    entry.signature = [
      entry.text ? `${entry.text.id}:${entry.text.color}` : '',
      ...entry.inks.map(({ id, mark }) => `${id}:${mark.upd}:${mark.color}`),
    ].join('|')
  }
  return entries
}
