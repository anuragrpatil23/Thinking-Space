import type { RefObject } from 'react'
import {
  createCanvasAttentionBlock,
  creditCanvasAttentionBlock,
  finishCanvasAttentionBlock,
  observeCanvasViewportBlock,
  type CanvasAttentionStateBlock,
  type CanvasViewportRectBlock,
} from '@/services/lego_blocks/units/canvasAttentionBlock'
import {
  createPdfAttentionBlock,
  creditPdfAttentionBlock,
  finishPdfAttentionBlock,
  observePdfPageBlock,
  type PdfAttentionStateBlock,
} from '@/services/lego_blocks/units/pdfAttentionBlock'
import { suspendReadingAttentionBlock } from '@/services/lego_blocks/units/readingAttentionBlock'
import type { ThinkingspaceReadingSource, ThinkingspaceReadingWhere } from '@/services/lego_blocks/units/thinkingspaceReadingParserBlock'

// Where in a document a sitting was spent: the stations of a canvas, the pages
// of a PDF, or how far a scroll went.

/** Reads the canvas viewport in world coordinates, or null when the canvas
 *  isn't ready. Supplied only by Excalidraw surfaces. */
export type CanvasViewportSampler = () => CanvasViewportRectBlock | null

/** Element ids intersecting a rect, sampled once when a station closes. */
export type CanvasElementSampler = (rect: CanvasViewportRectBlock) => string[]

/** The page currently being read, 1-based, or null before the document loads.
 *  PdfDocumentBlock already derives this from an IntersectionObserver over the
 *  page elements; this hook consumes it rather than recomputing it. */
export type PdfPageSampler = () => number | null

/** What a canvas surface publishes: where the viewport is, and which elements
 *  a rect covered when it was left. Supplied together because a station close
 *  needs both, and half of them is a station with no drift hint — which is how
 *  the first real recording came out. */
export interface CanvasSamplersBlock {
  sample: CanvasViewportSampler
  sampleElements: CanvasElementSampler
}

/** How a surface says where the reader is. */
export interface ReadingWhereSamplersBlock {
  /** Scroll container, for the markdown `where`. */
  scrollRef?: RefObject<HTMLElement | null>
  canvasSamplers?: CanvasSamplersBlock | null
  pageSampler?: PdfPageSampler | null
  /** How far through the document the reader is, 0..1, for a surface whose
   *  position is not a scroll offset (an EPUB: a CFI, read as a fraction of
   *  the book). Sampled on every credited signal and recorded as the `scroll`
   *  where, which is the same idea: deepest point and where it ended. */
  positionSampler?: (() => number | null) | null
}

function scrollRatioOf(el: HTMLElement | null): number | null {
  if (!el) return null
  const scrollable = el.scrollHeight - el.clientHeight
  if (scrollable <= 1) return null
  return Math.min(1, Math.max(0, el.scrollTop / scrollable))
}

/** Follows the place of one sitting after another in a document. */
export function createReadingWhereBlock(source: ThinkingspaceReadingSource, getOptions: () => ReadingWhereSamplersBlock) {
  const isCanvas = source === 'reading-draw'
  const isPdf = source === 'reading-pdf'
  let canvas: CanvasAttentionStateBlock | null = null
  let pdf: PdfAttentionStateBlock | null = null
  let maxScroll = 0
  let endScroll: number | null = null

  const reset = () => {
    // `null` rather than a timestamp: the first station / page dwell anchors
    // itself to the first observed signal, which is also where the document
    // total starts accruing. That is what keeps them summing to each other.
    canvas = isCanvas ? createCanvasAttentionBlock(null) : null
    pdf = isPdf ? createPdfAttentionBlock(null) : null
    maxScroll = 0
    endScroll = null
  }

  // Reading layout forces a reflow when a mutation is pending, so this is
  // called ONLY from scroll handling, where the browser has just finished
  // layout and the read is nearly free. Calling it from pointermove — as an
  // earlier version did — put a forced reflow in the middle of a gesture.
  const sampleScroll = () => {
    const ratio = scrollRatioOf(getOptions().scrollRef?.current ?? null)
    if (ratio === null) return
    endScroll = ratio
    if (ratio > maxScroll) maxScroll = ratio
  }

  /** A sign of presence was credited at `at`: where was it? */
  const credit = (at: number) => {
    const position = getOptions().positionSampler?.() ?? null
    if (position !== null && Number.isFinite(position)) {
      const ratio = Math.min(1, Math.max(0, position))
      endScroll = ratio
      if (ratio > maxScroll) maxScroll = ratio
    }
    if (pdf) {
      const page = getOptions().pageSampler?.() ?? null
      pdf = page !== null
        ? observePdfPageBlock(pdf, page, at)
        : creditPdfAttentionBlock(pdf, at)
    }
    if (!canvas) return
    const samplers = getOptions().canvasSamplers
    const rect = samplers?.sample() ?? null
    canvas = rect
      ? observeCanvasViewportBlock(
          canvas, rect, at, samplers?.sampleElements,
        )
      : creditCanvasAttentionBlock(canvas, at)
  }

  /** The reader left: the clock of the station or page stands still. */
  const suspend = () => {
    if (canvas?.current) {
      canvas = {
        ...canvas,
        current: {
          rect: canvas.current.rect,
          attention: suspendReadingAttentionBlock(canvas.current.attention),
        },
      }
    }
    if (pdf?.current) {
      pdf = {
        ...pdf,
        current: {
          page: pdf.current.page,
          attention: suspendReadingAttentionBlock(pdf.current.attention),
        },
      }
    }
  }

  const finish = (endMs: number): ThinkingspaceReadingWhere | undefined => {
    if (isCanvas) {
      const stations = canvas
        ? finishCanvasAttentionBlock(
            canvas, endMs, getOptions().canvasSamplers?.sampleElements,
          )
        : []
      if (stations.length > 0) return { kind: 'canvas', stations }
    } else if (isPdf) {
      const { pages, maxPage } = pdf
        ? finishPdfAttentionBlock(pdf, endMs)
        : { pages: [], maxPage: 0 }
      if (pages.length > 0) return { kind: 'pdf', pages, maxPage }
    } else if (maxScroll > 0 || endScroll !== null) {
      return {
        kind: 'scroll',
        max: maxScroll,
        ...(endScroll !== null ? { end: endScroll } : {}),
      }
    }
    return undefined
  }

  reset()
  return { reset, sampleScroll, credit, suspend, finish, stations: () => (canvas ? canvas.closed.length + 1 : 0) }
}
