import type { ReadingMarkBlock, ReadingMarksSessionOrch } from '@/services/orchestrators/readingMarksOrch'
import { READING_MARK_STROKE_UNIT_BLOCK, packReadingMarkStrokeBlock } from '@/services/lego_blocks/units/readingMarkBlock'
import { simplifyStrokeBlock } from '@/services/lego_blocks/units/pdfAnnotationGeometryBlock'
import { resolvePdfStrokeThicknessBlock, type PdfMarkStyleBlock } from '@/services/lego_blocks/units/pdfMarkStyleBlock'
import { epubCfiBlock, type EpubInkOriginBlock, type EpubMarkViewBlock } from '@/components/lego_blocks/units/epubMarkDrawingBlock'
import { epubPointsBoxBlock, type EpubBoxBlock } from '@/components/lego_blocks/units/epubMarkHitBlock'
import {
  EPUB_INK_SCALE_BLOCK,
  epubAnchorBlockForStrokeBlock,
  epubBlockOriginBlock,
  epubRangeTextBlock,
  epubWordsMarkedByStrokeBlock,
  expandEpubRangeToWordsBlock,
  toEpubInkUnitsBlock,
  type EpubPointBlock,
} from '@/components/lego_blocks/units/epubPencilGeometryBlock'

// Turns what the reader did in a book into the record that is stored. Where a
// mark is, is a CFI: the EPUB standard's address for a range of text, which
// survives a change of font size or page width. Ink is addressed by the CFI of
// the block it was written beside, its points relative to that block.

/* Strokes this close in time and place are one mark: a handwritten word. */
const INK_GROUP_WINDOW_MS_BLOCK = 1500
const INK_GROUP_REACH_PX_BLOCK = 48
/* A third of a CSS pixel: nothing the reader could see is dropped. */
const INK_SIMPLIFY_PX_BLOCK = 0.33
/* The pen nib in CSS px per unit of the PDF reader's nib thickness. */
const INK_PX_PER_NIB_BLOCK = 1.25

export interface EpubPlaceBlock { fraction: number; chapter: string }

/** What a new mark is made with. Functions, because a pen's strokes end long
    after the listener that hears them was made. */
export interface EpubMarkDeskBlock {
  /** The store of this book's marks, null until the book is open. */
  session: () => ReadingMarksSessionOrch | null
  mint: (now: number) => string
  /** Where the reader is now, recorded on a new mark. */
  place: () => EpubPlaceBlock
  /** What the Pencil does now, and in which colour and nib. */
  penStyle: () => PdfMarkStyleBlock
}

export function epubPenWidthBlock(nib: PdfMarkStyleBlock['nib']): number {
  return resolvePdfStrokeThicknessBlock(nib) * INK_PX_PER_NIB_BLOCK
}

/** A highlight, ready to store. */
export function epubTextMarkBlock(params: {
  now: number
  quote: string
  cfi: string
  place: EpubPlaceBlock
  color: string
}): ReadingMarkBlock {
  const { now, quote, cfi, place, color } = params
  return {
    kind: 'text',
    style: 'highlight',
    at: now,
    upd: now,
    quote,
    loc: { cfi },
    pos: Number(place.fraction.toFixed(5)),
    ...(place.chapter ? { where: place.chapter } : {}),
    color,
    origin: 'app',
    del: 0,
  }
}

/** Stores the highlighter's band as a highlight of whole words. */
export function writeEpubPenHighlightBlock(
  desk: EpubMarkDeskBlock,
  view: EpubMarkViewBlock,
  index: number,
  band: Range | null,
): void {
  const session = desk.session()
  const words = band ? expandEpubRangeToWordsBlock(band) : null
  if (!session || !words) return
  const cfi = epubCfiBlock(view, index, words)
  if (cfi === null) return
  const now = Date.now()
  session.put(desk.mint(now), epubTextMarkBlock({
    now, cfi, quote: epubRangeTextBlock(words), place: desk.place(), color: desk.penStyle().highlightColorKey,
  }))
}

interface LastInkBlock {
  id: string
  doc: Document
  at: number
  box: EpubBoxBlock
  origin: EpubInkOriginBlock
}

const nearInkBlock = (last: LastInkBlock, doc: Document, now: number, box: EpubBoxBlock) => {
  const reach = INK_GROUP_REACH_PX_BLOCK
  return last.doc === doc && now - last.at < INK_GROUP_WINDOW_MS_BLOCK
    && box.minX <= last.box.maxX + reach && box.maxX >= last.box.minX - reach
    && box.minY <= last.box.maxY + reach && box.maxY >= last.box.minY - reach
}

/** Stores the pen's strokes: one near the last in time and place joins its
    mark, any other begins a new one. */
export function createEpubInkWriterBlock(desk: EpubMarkDeskBlock, view: EpubMarkViewBlock) {
  let last: LastInkBlock | null = null

  const joinLast = (session: ReadingMarksSessionOrch, doc: Document, raw: EpubPointBlock[], points: EpubPointBlock[], now: number) => {
    const box = epubPointsBoxBlock(points)
    if (!last || !nearInkBlock(last, doc, now, box)) return false
    const grown = session.get(last.id)
    if (!grown || grown.del !== 0) return false
    session.put(last.id, {
      ...grown,
      strokes: [...(grown.strokes ?? []), packReadingMarkStrokeBlock(toEpubInkUnitsBlock(points, last.origin))],
      quote: grown.quote || epubWordsMarkedByStrokeBlock(doc, raw),
    })
    last.at = now
    last.box = {
      minX: Math.min(last.box.minX, box.minX), minY: Math.min(last.box.minY, box.minY),
      maxX: Math.max(last.box.maxX, box.maxX), maxY: Math.max(last.box.maxY, box.maxY),
    }
    return true
  }

  const write = (doc: Document, index: number, raw: EpubPointBlock[]) => {
    const session = desk.session()
    const points = simplifyStrokeBlock(raw, INK_SIMPLIFY_PX_BLOCK)
    if (!session || points.length < 2) return
    const style = desk.penStyle()
    const now = Date.now()
    if (joinLast(session, doc, raw, points, now)) return

    const block = epubAnchorBlockForStrokeBlock(doc, points)
    const origin = block ? epubBlockOriginBlock(block) : null
    if (!block || !origin) return
    const range = doc.createRange()
    range.selectNode(block)
    const cfi = epubCfiBlock(view, index, range)
    if (cfi === null) return
    const blockText = (block.textContent ?? '').replace(/\s+/g, ' ').trim()
    const place = desk.place()
    const id = desk.mint(now)
    session.put(id, {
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
      width: Number(((epubPenWidthBlock(style.nib) * EPUB_INK_SCALE_BLOCK) / origin.width).toFixed(2)),
    })
    last = { id, doc, at: now, box: epubPointsBoxBlock(points), origin }
  }

  /** The next stroke begins a new mark, however near it is. */
  const endWord = () => { last = null }
  return { write, endWord }
}
