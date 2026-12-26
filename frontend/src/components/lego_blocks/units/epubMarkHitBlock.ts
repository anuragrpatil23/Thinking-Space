import type { ReadingMarksSessionOrch } from '@/services/orchestrators/readingMarksOrch'
import {
  epubInkStrokesInPageBlock,
  type EpubDrawEntryBlock,
  type EpubInkOriginBlock,
} from '@/components/lego_blocks/units/epubMarkDrawingBlock'
import { epubPointToSegmentBlock, type EpubPointBlock } from '@/components/lego_blocks/units/epubPencilGeometryBlock'

// Which of a book's marks is under a finger or under the eraser. Asked here and
// not of foliate: foliate finds an annotation by its range's boxes, and ink's
// range is its whole paragraph, so a tap anywhere in a paragraph with a margin
// note would open the note, and a tap on the note itself (in the margin,
// outside the paragraph) would not.

const ERASER_RADIUS_PX_BLOCK = 9
const TAP_REACH_PX_BLOCK = 12

/** The marks of the book as they were last drawn. */
export interface EpubDrawnMarksBlock {
  /** cfi -> what is drawn there. */
  entries: ReadonlyMap<string, EpubDrawEntryBlock>
  /** cfi -> where it was last drawn. */
  places: ReadonlyMap<string, EpubDrawnPlaceBlock>
}

/** In its section's coordinates: the boxes of the words, and what each ink mark is measured from. */
export interface EpubDrawnPlaceBlock {
  doc: Document
  rects: DOMRect[]
  origins: ReadonlyMap<string, EpubInkOriginBlock>
}

export interface EpubBoxBlock { minX: number; minY: number; maxX: number; maxY: number }

export function epubPointsBoxBlock(points: readonly EpubPointBlock[]): EpubBoxBlock {
  const box = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity }
  for (const p of points) {
    box.minX = Math.min(box.minX, p.x); box.maxX = Math.max(box.maxX, p.x)
    box.minY = Math.min(box.minY, p.y); box.maxY = Math.max(box.maxY, p.y)
  }
  return box
}

function nearStrokeBlock(stroke: readonly EpubPointBlock[], point: EpubPointBlock, reach: number): boolean {
  for (let index = 0; index < stroke.length; index += 1) {
    if (epubPointToSegmentBlock(point, stroke[index], stroke[index + 1] ?? stroke[index]) <= reach) return true
  }
  return false
}

const inRectBlock = (rect: DOMRect, point: EpubPointBlock) =>
  point.x >= rect.left && point.x <= rect.right && point.y >= rect.top && point.y <= rect.bottom

/** The mark under a point in a section, or null. Ink is tested against its
    strokes and text against its boxes; among several hits the smallest wins,
    ink at a tenth of its box (handwriting is mostly empty space). */
export function epubMarkAtPointBlock(marks: EpubDrawnMarksBlock, doc: Document, point: EpubPointBlock): string | null {
  let best: { id: string; area: number } | null = null
  for (const [cfi, drawn] of marks.places) {
    if (drawn.doc !== doc) continue
    const entry = marks.entries.get(cfi)
    if (!entry) continue
    for (const ink of entry.inks) {
      const origin = drawn.origins.get(ink.id)
      if (!origin) continue
      const strokes = epubInkStrokesInPageBlock(ink.mark, origin)
      if (!strokes.some((stroke) => nearStrokeBlock(stroke, point, TAP_REACH_PX_BLOCK))) continue
      const box = epubPointsBoxBlock(strokes.flat())
      const area = Math.max(1, (box.maxX - box.minX) * (box.maxY - box.minY)) / 10
      if (!best || area < best.area) best = { id: ink.id, area }
    }
    if (entry.text && drawn.rects.some((rect) => inRectBlock(rect, point))) {
      const area = drawn.rects.reduce((sum, rect) => sum + rect.width * rect.height, 0)
      if (!best || area < best.area) best = { id: entry.text.id, area }
    }
  }
  return best?.id ?? null
}

/** The eraser: ink a stroke at a time, a highlight whole. Reads the marks from
    the store, not from the last render (HIGHLIGHTS.md). */
export function eraseEpubMarksBlock(
  session: ReadingMarksSessionOrch,
  marks: EpubDrawnMarksBlock,
  doc: Document,
  points: readonly EpubPointBlock[],
): void {
  for (const [cfi, drawn] of marks.places) {
    if (drawn.doc !== doc) continue
    const entry = marks.entries.get(cfi)
    if (!entry) continue
    if (entry.text) {
      const hit = points.some((point) => drawn.rects.some((rect) => inRectBlock(rect, point)))
      if (hit && session.get(entry.text.id)?.del === 0) session.remove(entry.text.id)
    }
    for (const { id } of entry.inks) {
      const origin = drawn.origins.get(id)
      if (!origin) continue
      const mark = session.get(id)
      if (!mark || mark.del !== 0 || !mark.strokes) continue
      const inPage = epubInkStrokesInPageBlock(mark, origin)
      const kept = mark.strokes.filter((_, index) =>
        !points.some((point) => nearStrokeBlock(inPage[index] ?? [], point, ERASER_RADIUS_PX_BLOCK)))
      if (kept.length === mark.strokes.length) continue
      if (kept.length === 0) session.remove(id)
      else session.put(id, { ...mark, strokes: kept })
    }
  }
}
