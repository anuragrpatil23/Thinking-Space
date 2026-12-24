import {
  resolveReadingMarkRgbOrch,
  type LiveReadingMarkBlock,
  type ReadingMarkBlock,
} from '@/services/orchestrators/readingMarksOrch'
import { READING_MARK_STROKE_UNIT_BLOCK, unpackReadingMarkStrokeBlock } from '@/services/lego_blocks/units/readingMarkBlock'
import {
  EPUB_INK_SCALE_BLOCK,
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

/** The CFI of a range, or null where foliate cannot give one. */
export function epubCfiBlock(view: EpubMarkViewBlock, index: number, range: Range): string | null {
  try {
    return view.getCFI(index, range)
  } catch {
    return null
  }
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

/** The origin ink is drawn from: the block's first box, which is what foliate
    hands the draw for a range around the whole block. */
export function epubInkOriginBlock(rects: readonly DOMRect[]): EpubInkOriginBlock | null {
  const first = rects.find((rect) => rect.width >= 1)
  return first ? { left: first.left, top: first.top, width: first.width } : null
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
  overlayer: EpubOverlayerBlock,
): SVGElement {
  const group = epubSvgGroupBlock()
  if (!entry) return group
  if (entry.text) group.append(overlayer.highlight(rects, { color: epubMarkRgbBlock(entry.text.color) }) as SVGElement)
  const origin = epubInkOriginBlock(rects)
  if (!origin) return group
  for (const { mark } of entry.inks) {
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
