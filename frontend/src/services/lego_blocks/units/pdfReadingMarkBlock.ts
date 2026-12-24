// Reading marks, in a PDF's terms: how a mark is drawn on a page, how a tap
// finds one, and how an annotation that already lives inside a PDF becomes a
// mark. Pure functions; the pdf.js calls live in pdfMarkImportOrch.

import {
  PDF_MARK_PALETTE_BLOCK,
} from '@/services/lego_blocks/units/pdfMarkStyleBlock'
import type {
  PdfAnnotationDraftBlock,
  PointBlock,
} from '@/services/lego_blocks/units/pdfAnnotationGeometryBlock'
import {
  importedReadingMarkIdBlock,
  packReadingMarkStrokeBlock,
  unpackReadingMarkStrokeBlock,
  READING_MARK_STROKE_UNIT_BLOCK,
  type LiveReadingMarkBlock,
  type ReadingMarkBlock,
} from '@/services/lego_blocks/units/readingMarkBlock'

export const PDF_HIGHLIGHT_OPACITY_BLOCK = 0.4

type RgbBlock = [number, number, number]

/** A palette key, or '#rrggbb' for a colour another app chose. */
export function resolveReadingMarkRgbBlock(color: string): RgbBlock {
  const hex = /^#([0-9a-f]{6})$/i.exec(color)
  if (hex) {
    const value = parseInt(hex[1], 16)
    return [(value >> 16) & 255, (value >> 8) & 255, value & 255]
  }
  return (PDF_MARK_PALETTE_BLOCK.find((entry) => entry.key === color) ?? PDF_MARK_PALETTE_BLOCK[0]).rgb
}

/** The palette key for a colour when it is one of ours, else its hex. Keeps an
 *  imported yellow the same yellow the colour picker shows as selected. */
export function readingMarkColorFromRgbBlock(rgb: ArrayLike<number> | null | undefined): string {
  if (!rgb || rgb.length < 3) return PDF_MARK_PALETTE_BLOCK[0].key
  const [r, g, b] = [Math.round(rgb[0]), Math.round(rgb[1]), Math.round(rgb[2])]
  const known = PDF_MARK_PALETTE_BLOCK.find((entry) =>
    entry.rgb[0] === r && entry.rgb[1] === g && entry.rgb[2] === b)
  if (known) return known.key
  return `#${[r, g, b].map((channel) => Math.max(0, Math.min(255, channel)).toString(16).padStart(2, '0')).join('')}`
}

/** How far through the document a point is. `yTop` is in PDF space (y up). */
export function pdfReadingMarkPosBlock(
  page: number,
  yTop: number,
  pageHeight: number,
  numPages: number,
): number {
  if (numPages <= 0) return 0
  const within = pageHeight > 0 ? Math.max(0, Math.min(1, 1 - yTop / pageHeight)) : 0
  return Number(((page - 1 + within) / numPages).toFixed(5))
}

function quadsTopBlock(quads: ArrayLike<number>): number {
  let top = -Infinity
  for (let index = 1; index < quads.length; index += 2) top = Math.max(top, quads[index])
  return Number.isFinite(top) ? top : 0
}

export function pdfTextMarkBlock(params: {
  page: number
  quads: number[]
  quote: string
  color: string
  style?: 'highlight' | 'underline'
  pageHeight: number
  numPages: number
  now?: number
}): ReadingMarkBlock {
  const now = params.now ?? Date.now()
  return {
    kind: 'text',
    style: params.style ?? 'highlight',
    at: now,
    upd: now,
    quote: params.quote,
    loc: { page: params.page, quads: params.quads.map((value) => Number(value.toFixed(2))) },
    pos: pdfReadingMarkPosBlock(params.page, quadsTopBlock(params.quads), params.pageHeight, params.numPages),
    color: params.color,
    origin: 'app',
    del: 0,
  }
}

export function pdfInkMarkBlock(params: {
  page: number
  strokes: readonly (readonly PointBlock[])[]
  quote: string
  color: string
  width: number
  pageHeight: number
  numPages: number
  now?: number
}): ReadingMarkBlock {
  const now = params.now ?? Date.now()
  let top = -Infinity
  for (const stroke of params.strokes) for (const point of stroke) top = Math.max(top, point.y)
  return {
    kind: 'ink',
    at: now,
    upd: now,
    quote: params.quote,
    loc: { page: params.page },
    pos: pdfReadingMarkPosBlock(params.page, Number.isFinite(top) ? top : 0, params.pageHeight, params.numPages),
    color: params.color,
    origin: 'app',
    del: 0,
    strokes: params.strokes.map((stroke) => packReadingMarkStrokeBlock(stroke)),
    dims: 2,
    unit: READING_MARK_STROKE_UNIT_BLOCK,
    width: params.width,
  }
}

/** What the page overlay draws for a mark, or null when the mark is not a
 *  drawable PDF mark (wrong format, or a location that did not survive). */
export function readingMarkToPdfDraftBlock(
  id: string,
  mark: ReadingMarkBlock,
): PdfAnnotationDraftBlock | null {
  const page = mark.loc.page
  if (typeof page !== 'number' || page < 1) return null
  const color = resolveReadingMarkRgbBlock(mark.color)
  if (mark.kind === 'text') {
    const quads = mark.loc.quads
    if (!Array.isArray(quads) || quads.length < 8) return null
    return {
      kind: 'highlight',
      id,
      pageNumber: page,
      quadPoints: quads,
      color,
      opacity: PDF_HIGHLIGHT_OPACITY_BLOCK,
      text: mark.quote,
      style: mark.style === 'underline' ? 'underline' : 'highlight',
    }
  }
  const unit = mark.unit ?? READING_MARK_STROKE_UNIT_BLOCK
  const dims = mark.dims ?? 2
  const inkList = (mark.strokes ?? [])
    .map((stroke) => {
      const flat: number[] = []
      for (const point of unpackReadingMarkStrokeBlock(stroke, dims, unit)) flat.push(point.x, point.y)
      return flat
    })
    .filter((stroke) => stroke.length >= 4)
  if (inkList.length === 0) return null
  return {
    kind: 'ink',
    id,
    pageNumber: page,
    inkList,
    color,
    opacity: 1,
    thickness: mark.width ?? 1.6,
  }
}

function distanceToSegmentBlock(point: PointBlock, a: PointBlock, b: PointBlock): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const lengthSquared = dx * dx + dy * dy
  const t = lengthSquared === 0
    ? 0
    : Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / lengthSquared))
  return Math.hypot(point.x - (a.x + t * dx), point.y - (a.y + t * dy))
}

/**
 * The mark under a tap, or null. `point` and `tolerance` are in PDF units.
 *
 * Text marks are tested first and ink second, and among several hits the
 * smallest wins: a short highlight inside a long one, or a margin note drawn
 * across a highlighted paragraph, must stay reachable.
 */
export function hitTestPdfMarksBlock(
  drafts: readonly PdfAnnotationDraftBlock[],
  page: number,
  point: PointBlock,
  tolerance: number,
): string | null {
  let best: { id: string; area: number } | null = null
  for (const draft of drafts) {
    if (draft.pageNumber !== page) continue
    if (draft.kind === 'highlight') {
      const q = draft.quadPoints
      let area = 0
      let inside = false
      for (let index = 0; index + 7 < q.length; index += 8) {
        const left = Math.min(q[index], q[index + 4])
        const right = Math.max(q[index + 2], q[index + 6])
        const top = Math.max(q[index + 1], q[index + 3])
        const bottom = Math.min(q[index + 5], q[index + 7])
        area += Math.max(0, right - left) * Math.max(0, top - bottom)
        if (point.x >= left - tolerance / 2 && point.x <= right + tolerance / 2
          && point.y >= bottom - tolerance / 2 && point.y <= top + tolerance / 2) inside = true
      }
      if (inside && (!best || area < best.area)) best = { id: draft.id, area }
      continue
    }
    let near = false
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    for (const stroke of draft.inkList) {
      for (let index = 0; index + 1 < stroke.length; index += 2) {
        const a = { x: stroke[index], y: stroke[index + 1] }
        minX = Math.min(minX, a.x); maxX = Math.max(maxX, a.x)
        minY = Math.min(minY, a.y); maxY = Math.max(maxY, a.y)
        if (near) continue
        const b = index + 3 < stroke.length ? { x: stroke[index + 2], y: stroke[index + 3] } : a
        if (distanceToSegmentBlock(point, a, b) <= tolerance) near = true
      }
    }
    /* Ink competes at a tenth of its box: handwriting is mostly empty space,
       so its bounding box overstates how much page it claims. */
    const area = Math.max(1, (maxX - minX) * (maxY - minY)) / 10
    if (near && (!best || area < best.area)) best = { id: draft.id, area }
  }
  return best?.id ?? null
}

export interface PdfMarkErasureBlock {
  id: string
  /** The strokes left after the pass, as stored. Absent: the whole mark goes. */
  strokes?: number[][]
}

/**
 * What an eraser pass removes. `points` and `radius` are in PDF units.
 *
 * Ink is erased a stroke at a time — a handwritten word is one mark of several
 * strokes, and rubbing out one letter must not take the word. A highlight is
 * one band of text and goes whole.
 */
export function erasePdfMarksAtBlock(
  live: readonly LiveReadingMarkBlock[],
  page: number,
  points: readonly PointBlock[],
  radius: number,
): PdfMarkErasureBlock[] {
  const erasures: PdfMarkErasureBlock[] = []
  if (points.length === 0) return erasures
  for (const { id, mark } of live) {
    if (mark.loc.page !== page) continue

    if (mark.kind === 'text') {
      const q = mark.loc.quads ?? []
      let hit = false
      for (let index = 0; index + 7 < q.length && !hit; index += 8) {
        const left = Math.min(q[index], q[index + 4])
        const right = Math.max(q[index + 2], q[index + 6])
        const top = Math.max(q[index + 1], q[index + 3])
        const bottom = Math.min(q[index + 5], q[index + 7])
        hit = points.some((point) =>
          point.x >= left && point.x <= right && point.y >= bottom && point.y <= top)
      }
      if (hit) erasures.push({ id })
      continue
    }

    const stored = mark.strokes ?? []
    const dims = mark.dims ?? 2
    const unit = mark.unit ?? READING_MARK_STROKE_UNIT_BLOCK
    const kept = stored.filter((stroke) => {
      const path = unpackReadingMarkStrokeBlock(stroke, dims, unit)
      for (let index = 0; index < path.length; index += 1) {
        const a = path[index]
        const b = path[index + 1] ?? a
        if (points.some((point) => distanceToSegmentBlock(point, a, b) <= radius)) return false
      }
      return true
    })
    if (kept.length === stored.length) continue
    erasures.push(kept.length === 0 ? { id } : { id, strokes: kept })
  }
  return erasures
}

/** The marks on screen as overlay drafts, in reading order. */
export function pdfDraftsFromReadingMarksBlock(
  live: readonly LiveReadingMarkBlock[],
): PdfAnnotationDraftBlock[] {
  const drafts: PdfAnnotationDraftBlock[] = []
  for (const { id, mark } of live) {
    const draft = readingMarkToPdfDraftBlock(id, mark)
    if (draft) drafts.push(draft)
  }
  return drafts
}

/** The fields of a pdf.js annotation the importer reads. */
export interface PdfEmbeddedAnnotationBlock {
  id: string
  subtype?: string
  quadPoints?: ArrayLike<number> | null
  inkLists?: ArrayLike<ArrayLike<number> | { x: number; y: number }[]> | null
  color?: ArrayLike<number> | null
  borderStyle?: { width?: number } | null
  modificationDate?: string | null
  contentsObj?: { str?: string } | null
  /** Set by our own exporter: the mark this annotation was written from. */
  markId?: string | null
}

/** A text run on the page, as pdf.js reports it. */
export interface PdfTextRunBlock {
  str: string
  /** [a, b, c, d, e, f]; e and f are the run's left and baseline. */
  transform: ArrayLike<number>
  width: number
  height: number
}

const IMPORTABLE_SUBTYPES_BLOCK = new Set(['Highlight', 'Underline', 'Ink'])

export function isImportablePdfAnnotationBlock(annotation: PdfEmbeddedAnnotationBlock): boolean {
  return typeof annotation.subtype === 'string' && IMPORTABLE_SUBTYPES_BLOCK.has(annotation.subtype)
}

/** 'D:20260830101500+02'00'' -> ms, or null. */
export function parsePdfDateBlock(value: string | null | undefined): number | null {
  if (!value) return null
  const match = /^D:(\d{4})(\d{2})?(\d{2})?(\d{2})?(\d{2})?(\d{2})?(?:([+-])(\d{2})'?(\d{2})?)?/.exec(value)
  if (!match) return null
  const [, y, mo = '01', d = '01', h = '00', mi = '00', s = '00', sign, zoneHours = '00', zoneMinutes = '00'] = match
  const ms = Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(s))
  /* The time in the file is that of the place it was written in: east of Greenwich it is ahead. */
  const ahead = (Number(zoneHours) * 60 + Number(zoneMinutes)) * 60_000 * (sign === '-' ? -1 : 1)
  return Number.isFinite(ms) ? ms - ahead : null
}

/**
 * The words under a set of quads.
 *
 * pdf.js reports text in runs that are often a whole line, so a run is cut to
 * the part of it the quad covers, in proportion to the run's width, and then
 * widened to whole words. That is an estimate — glyph widths are not uniform —
 * but a highlight is made over words, and snapping to them recovers the right
 * ones far more often than not.
 */
export function pdfQuoteUnderQuadsBlock(
  quads: ArrayLike<number>,
  runs: readonly PdfTextRunBlock[],
): string {
  const parts: string[] = []
  for (let index = 0; index + 7 < quads.length; index += 8) {
    const left = Math.min(quads[index], quads[index + 4])
    const right = Math.max(quads[index + 2], quads[index + 6])
    const top = Math.max(quads[index + 1], quads[index + 3])
    const bottom = Math.min(quads[index + 5], quads[index + 7])
    for (const run of runs) {
      if (!run.str || run.width <= 0) continue
      const runLeft = run.transform[4]
      const runRight = runLeft + run.width
      const middle = run.transform[5] + (run.height || 0) * 0.35
      if (middle < bottom || middle > top) continue
      if (runRight <= left || runLeft >= right) continue
      const length = run.str.length
      let start = Math.max(0, Math.floor(((left - runLeft) / run.width) * length + 0.5))
      let end = Math.min(length, Math.ceil(((right - runLeft) / run.width) * length - 0.5))
      if (end <= start) continue
      while (start > 0 && /\S/.test(run.str[start - 1]) && /\S/.test(run.str[start])) start -= 1
      while (end < length && /\S/.test(run.str[end - 1]) && /\S/.test(run.str[end])) end += 1
      const piece = run.str.slice(start, end).trim()
      if (piece) parts.push(piece)
    }
  }
  return parts.join(' ').replace(/\s+/g, ' ').trim()
}

function flattenInkListBlock(list: ArrayLike<number> | { x: number; y: number }[]): PointBlock[] {
  const points: PointBlock[] = []
  const first = (list as ArrayLike<unknown>)[0]
  if (first && typeof first === 'object') {
    for (const point of list as { x: number; y: number }[]) points.push({ x: point.x, y: point.y })
    return points
  }
  const flat = list as ArrayLike<number>
  for (let index = 0; index + 1 < flat.length; index += 2) points.push({ x: flat[index], y: flat[index + 1] })
  return points
}

/**
 * A mark for an annotation found inside a PDF, with the id it must have.
 *
 * `upd` is the annotation's own date, never "now". Two devices import the same
 * annotation at different times; if the later import stamped the present, it
 * would beat an edit the reader had already made to the earlier device's copy.
 * With the annotation's date, anything the reader does afterwards is newer.
 */
export function pdfAnnotationToReadingMarkBlock(params: {
  sourceId: string
  page: number
  annotation: PdfEmbeddedAnnotationBlock
  runs: readonly PdfTextRunBlock[]
  pageHeight: number
  numPages: number
}): { id: string; mark: ReadingMarkBlock } | null {
  const { sourceId, page, annotation, runs, pageHeight, numPages } = params
  if (!isImportablePdfAnnotationBlock(annotation)) return null
  const stamp = parsePdfDateBlock(annotation.modificationDate) ?? 1
  const color = readingMarkColorFromRgbBlock(annotation.color)
  const note = annotation.contentsObj?.str?.trim()

  if (annotation.subtype === 'Ink') {
    const strokes = Array.from(annotation.inkLists ?? [], flattenInkListBlock)
      .filter((stroke) => stroke.length >= 2)
    if (strokes.length === 0) return null
    const coordinates: number[] = []
    for (const stroke of strokes) for (const point of stroke) coordinates.push(point.x, point.y)
    const mark = pdfInkMarkBlock({
      page,
      strokes,
      quote: '',
      color,
      width: annotation.borderStyle?.width || 1.6,
      pageHeight,
      numPages,
      now: stamp,
    })
    return {
      id: annotation.markId || importedReadingMarkIdBlock(sourceId, page, coordinates),
      mark: { ...mark, origin: 'pdf-import', ...(note ? { note } : {}) },
    }
  }

  const quads = annotation.quadPoints
  if (!quads || quads.length < 8) return null
  const mark = pdfTextMarkBlock({
    page,
    quads: Array.from(quads),
    quote: pdfQuoteUnderQuadsBlock(quads, runs),
    color,
    style: annotation.subtype === 'Underline' ? 'underline' : 'highlight',
    pageHeight,
    numPages,
    now: stamp,
  })
  return {
    id: annotation.markId || importedReadingMarkIdBlock(sourceId, page, quads),
    mark: { ...mark, origin: 'pdf-import', ...(note ? { note } : {}) },
  }
}
