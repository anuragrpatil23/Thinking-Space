// Brings the annotations that already live inside a PDF into the reading-mark
// store, and stops the page raster from drawing them a second time.
//
// Two jobs, both per page:
//
//  1. **Hide.** Every highlight, underline and ink annotation in the file is
//     flagged `noView` in pdf.js's annotation storage, so the canvas does not
//     paint it. The overlay draws the mark from the store instead — which is
//     what makes it something the reader can tap, recolour and delete. This
//     happens on every open, because the annotation is still in the file.
//  2. **Import.** An annotation the store has never seen becomes a mark. One it
//     has seen, alive or deleted, is left alone: that is what keeps a highlight
//     the reader deleted from coming back.
//
// The PDF is never written. docs/contracts/HIGHLIGHTS.md, "PDF importer".

import type { PDFDocumentProxy } from 'pdfjs-dist'
import type { ReadingMarksSessionOrch } from '@/services/orchestrators/readingMarksOrch'
import {
  isImportablePdfAnnotationBlock,
  pdfAnnotationToReadingMarkBlock,
  type PdfEmbeddedAnnotationBlock,
  type PdfTextRunBlock,
} from '@/services/lego_blocks/units/pdfReadingMarkBlock'

const IMPORT_STAMPS_KEY_ORCH = 'thinkspc:pdf-mark-import-stamps'
const MAX_STAMPS_ORCH = 400

function readStampsOrch(): Record<string, string> {
  try {
    const raw = localStorage.getItem(IMPORT_STAMPS_KEY_ORCH)
    const parsed: unknown = raw ? JSON.parse(raw) : null
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? parsed as Record<string, string>
      : {}
  } catch {
    return {}
  }
}

function writeStampOrch(sourceId: string, stamp: string): void {
  try {
    const stamps = readStampsOrch()
    delete stamps[sourceId]
    stamps[sourceId] = stamp
    const keys = Object.keys(stamps)
    for (const key of keys.slice(0, Math.max(0, keys.length - MAX_STAMPS_ORCH))) delete stamps[key]
    localStorage.setItem(IMPORT_STAMPS_KEY_ORCH, JSON.stringify(stamps))
  } catch {
    // The sweep simply runs again on the next open.
  }
}

export interface PdfMarkImporterOrch {
  /** Resolves once this page's embedded marks are hidden and imported. Await
   *  it before rastering the page, or a mark is drawn twice. */
  ensurePage(pageNumber: number): Promise<void>
  /** Import every page, in the background, when the file has changed since
   *  this device last did. */
  sweep(): Promise<void>
  cancel(): void
}

export function createPdfMarkImporterOrch(params: {
  doc: PDFDocumentProxy
  session: ReadingMarksSessionOrch
  /** Changes whenever the file's bytes do. */
  fileStamp: string
}): PdfMarkImporterOrch {
  const { doc, session, fileStamp } = params
  const pages = new Map<number, Promise<void>>()
  let cancelled = false

  const importPageOrch = async (pageNumber: number): Promise<void> => {
    await session.ready
    if (cancelled) return
    const page = await doc.getPage(pageNumber)
    const annotations = (await page.getAnnotations({ intent: 'display' })) as PdfEmbeddedAnnotationBlock[]
    const embedded = annotations.filter(isImportablePdfAnnotationBlock)
    if (embedded.length === 0 || cancelled) return

    for (const annotation of embedded) {
      doc.annotationStorage.setValue(annotation.id, { noView: true })
    }

    const pageHeight = page.view[3] - page.view[1]
    let runs: PdfTextRunBlock[] | null = null
    for (const annotation of embedded) {
      /* Converted once without text to learn the id; the text layer is only
         read for a page that turns out to hold something new. */
      const probe = pdfAnnotationToReadingMarkBlock({
        sourceId: session.source.id, page: pageNumber, annotation, runs: [], pageHeight, numPages: doc.numPages,
      })
      if (!probe || session.has(probe.id)) continue
      if (runs === null && annotation.subtype !== 'Ink') {
        try {
          const content = await page.getTextContent()
          runs = content.items.filter((item): item is typeof item & PdfTextRunBlock =>
            'str' in item && 'transform' in item) as PdfTextRunBlock[]
        } catch {
          runs = []
        }
        if (cancelled) return
      }
      const imported = pdfAnnotationToReadingMarkBlock({
        sourceId: session.source.id, page: pageNumber, annotation, runs: runs ?? [], pageHeight, numPages: doc.numPages,
      })
      if (imported && !session.has(imported.id)) {
        session.put(imported.id, imported.mark, { keepUpd: true })
      }
    }
  }

  const ensurePage = (pageNumber: number): Promise<void> => {
    let pending = pages.get(pageNumber)
    if (!pending) {
      /* A page that cannot be read is drawn as the file has it. */
      pending = importPageOrch(pageNumber).catch((error) => {
        console.warn('[pdfMarkImportOrch] page import failed:', pageNumber, error)
      })
      pages.set(pageNumber, pending)
    }
    return pending
  }

  return {
    ensurePage,
    async sweep() {
      if (readStampsOrch()[session.source.id] === fileStamp) return
      for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber += 1) {
        if (cancelled) return
        await ensurePage(pageNumber)
        /* Yield between pages: this runs while the reader is reading. */
        if (pageNumber % 4 === 0) await new Promise((resolve) => setTimeout(resolve, 0))
      }
      if (!cancelled) writeStampOrch(session.source.id, fileStamp)
    },
    cancel() {
      cancelled = true
    },
  }
}
