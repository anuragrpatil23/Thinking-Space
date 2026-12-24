import { boundingRectBlock, type PointBlock } from '@/services/lego_blocks/units/pdfAnnotationGeometryBlock'

/* Strokes this close together in time and on the page are one piece of
   handwriting — a word is several strokes, and a note on it, or a tap to
   delete it, has to mean the word. */
const INK_GROUP_WINDOW_MS_BLOCK = 1500
const INK_GROUP_REACH_PDF_BLOCK = 48

export interface PdfInkGroupBlock {
  page: number
  /** When its last stroke was made, ms. */
  at: number
  strokes: readonly (readonly PointBlock[])[]
  /** The words it marks; empty for a note in the margin. */
  quote: string
  /** [xMin, yMin, xMax, yMax], in PDF units. */
  box: readonly [number, number, number, number]
}

export function startPdfInkGroupBlock(page: number, points: readonly PointBlock[], quote: string, now: number): PdfInkGroupBlock {
  return { page, at: now, strokes: [points], quote, box: boundingRectBlock(points) }
}

/** The group with a new stroke in it, or null when the stroke starts one of its own. */
export function growPdfInkGroupBlock(group: PdfInkGroupBlock, stroke: PdfInkGroupBlock): PdfInkGroupBlock | null {
  const reach = INK_GROUP_REACH_PDF_BLOCK
  const [left, bottom, right, top] = group.box
  const [strokeLeft, strokeBottom, strokeRight, strokeTop] = stroke.box
  const near = strokeLeft <= right + reach && strokeRight >= left - reach
    && strokeBottom <= top + reach && strokeTop >= bottom - reach
  if (group.page !== stroke.page || stroke.at - group.at >= INK_GROUP_WINDOW_MS_BLOCK || !near) return null
  return {
    page: group.page,
    at: stroke.at,
    strokes: [...group.strokes, ...stroke.strokes],
    quote: group.quote || stroke.quote,
    box: [
      Math.min(left, strokeLeft), Math.min(bottom, strokeBottom),
      Math.max(right, strokeRight), Math.max(top, strokeTop),
    ],
  }
}
