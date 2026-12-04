// What the PDF viewer needs to keep its marks in the reading-mark store: open
// the store for a document, and turn marks into what a page draws and back.
// The viewer talks to this file rather than to the blocks underneath it.

import type { PDFDocumentProxy } from 'pdfjs-dist'
import {
  openReadingMarksOrch,
  type ReadingMarksSessionOrch,
} from '@/services/orchestrators/readingMarksOrch'
import { createPdfMarkImporterOrch, type PdfMarkImporterOrch } from '@/services/orchestrators/pdfMarkImportOrch'
import { mintReadingMarkIdBlock, readingSourceIdBlock } from '@/services/lego_blocks/units/readingMarkBlock'

export {
  erasePdfMarksAtBlock as erasePdfMarksAtOrch,
  hitTestPdfMarksBlock as hitTestPdfMarksOrch,
  pdfDraftsFromReadingMarksBlock as pdfDraftsFromReadingMarksOrch,
  pdfInkMarkBlock as pdfInkMarkOrch,
  pdfTextMarkBlock as pdfTextMarkOrch,
  resolveReadingMarkRgbBlock as resolveReadingMarkRgbOrch,
} from '@/services/lego_blocks/units/pdfReadingMarkBlock'
export { mintReadingMarkIdBlock as mintReadingMarkIdOrch }
export type { ReadingMarksSessionOrch, PdfMarkImporterOrch }
export type { LiveReadingMarkBlock, ReadingMarkBlock } from '@/services/lego_blocks/units/readingMarkBlock'

export interface PdfReadingMarksHandleOrch {
  session: ReadingMarksSessionOrch
  importer: PdfMarkImporterOrch
  close(): void
}

/**
 * The marks of one open PDF. The source id is the document's permanent id
 * (`fingerprints[0]`): the trailer's first /ID entry, which an incremental save
 * keeps, or a hash of the file's first bytes, which an incremental save also
 * keeps because it only ever appends.
 */
export function openPdfReadingMarksOrch(params: {
  doc: PDFDocumentProxy
  path: string
  fileSizeBytes: number
}): PdfReadingMarksHandleOrch {
  const { doc, path, fileSizeBytes } = params
  const [permanentId, modifiedId] = doc.fingerprints
  const name = path.split('/').pop() ?? path
  const session = openReadingMarksOrch({
    id: readingSourceIdBlock('pdf', permanentId ?? path),
    kind: 'pdf',
    path,
    title: name.replace(/\.pdf$/i, ''),
  })
  const importer = createPdfMarkImporterOrch({
    doc,
    session,
    fileStamp: `${fileSizeBytes}:${modifiedId ?? ''}`,
  })
  return {
    session,
    importer,
    close() {
      importer.cancel()
      session.close()
    },
  }
}
