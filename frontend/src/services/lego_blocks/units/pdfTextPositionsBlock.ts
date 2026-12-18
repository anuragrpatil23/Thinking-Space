import { DocumentProblemBlock, type DocumentOpenedWithBlock, type DocumentPasswordBlock } from './documentProblemBlock'

// Every piece of text in a PDF with where it sits, so a reader can rebuild a
// table's rows and columns. Items are exactly what pdf.js gives, in page
// order: nothing is merged, reordered or guessed (no OCR). Positions are in
// PDF units (1/72 inch) with y measured from the TOP of the page, the same
// way pdfplumber measures `top` (from the font's descent line): x and y agree
// with pdfplumber's `x0` and `top` for the same text.
//
// The pdf.js module is passed in, so the same code runs in the document
// reader's sandboxed window (the browser build) and in tests (Node's build).

export interface PdfTextItemBlock {
  /** As pdf.js gives it: may hold several words, a lone space, or nothing. */
  text: string
  x: number
  y: number
  width: number
  height: number
  /** The font's name within this file ("f1"), the same on every read. */
  fontName: string
}

export interface PdfTextPagesBlock {
  pages: { width: number; height: number; items: PdfTextItemBlock[] }[]
  openedWith: DocumentOpenedWithBlock
}

/** The part of pdf.js this needs; both of its builds fit. */
export interface PdfJsLikeBlock {
  getDocument(params: Record<string, unknown>): {
    promise: Promise<PdfDocLike>
    onPassword: ((update: (password: string) => void, reason: number) => void) | null
    destroy(): Promise<void>
  }
}
interface PdfDocLike {
  numPages: number
  getPage(n: number): Promise<{
    getViewport(o: { scale: number }): { width: number; height: number; convertToViewportPoint(x: number, y: number): number[] }
    getTextContent(): Promise<{ items: Array<{ str?: string; transform?: number[]; width?: number; height?: number; fontName?: string }>; styles?: Record<string, { descent?: number }> }>
    cleanup(): void
  }>
  destroy(): Promise<void>
}

const round = (value: number) => Math.round(value * 1000) / 1000

function isPdf(bytes: Uint8Array): boolean {
  // The header may follow up to 1 KB of junk; pdf.js accepts that too.
  const head = new TextDecoder('latin1').decode(bytes.subarray(0, 1024))
  return head.includes('%PDF-')
}

/** Read every page's text with positions, trying no password first, then each of `passwords`. */
export async function readPdfTextPositionsBlock(pdfjs: PdfJsLikeBlock, bytes: Uint8Array, passwords: DocumentPasswordBlock[] = [], extra: Record<string, unknown> = {}): Promise<PdfTextPagesBlock> {
  if (!isPdf(bytes)) throw new DocumentProblemBlock('not-pdf', 'This is not a PDF.')
  // pdf.js takes the buffer over; give it a copy so the caller's bytes stay usable.
  const task = pdfjs.getDocument({ data: bytes.slice(), isEvalSupported: false, disableFontFace: true, useSystemFonts: false, stopAtErrors: false, ...extra })
  let tried = -1
  let openedWith: DocumentOpenedWithBlock = 'none'
  let ranOut = false
  task.onPassword = (update) => {
    tried += 1
    const next = passwords[tried]
    if (!next) {
      ranOut = true
      void task.destroy()
      return
    }
    openedWith = { label: next.label }
    update(next.value)
  }

  let doc: PdfDocLike
  try {
    doc = await task.promise
  } catch (error) {
    if (ranOut || /password/i.test(error instanceof Error ? `${error.name} ${error.message}` : String(error))) {
      throw new DocumentProblemBlock('needs-password', passwords.length ? 'None of the saved passwords opens this PDF.' : 'This PDF is protected by a password.')
    }
    const name = error instanceof Error ? error.name : ''
    if (name === 'InvalidPDFException') throw new DocumentProblemBlock('unreadable', 'This PDF is damaged and cannot be read.')
    throw new DocumentProblemBlock('unreadable', `This PDF could not be read: ${error instanceof Error ? error.message : String(error)}`)
  }

  try {
    const pages: PdfTextPagesBlock['pages'] = []
    for (let n = 1; n <= doc.numPages; n += 1) {
      const page = await doc.getPage(n)
      const viewport = page.getViewport({ scale: 1 })
      const content = await page.getTextContent()
      const items: PdfTextItemBlock[] = []
      for (const item of content.items) {
        if (typeof item.str !== 'string' || !item.transform) continue
        const [, , c, d, e, f] = item.transform
        const height = item.height || Math.hypot(c, d)
        // The baseline's start, in top-left page coordinates (handles a cropped or rotated page).
        const [x, baseline] = viewport.convertToViewportPoint(e, f)
        // pdfminer (under pdfplumber) puts a glyph's box from the descent line up one font size.
        const descent = content.styles?.[item.fontName ?? '']?.descent ?? 0
        items.push({ text: item.str, x: round(x), y: round(baseline - height - descent * height), width: round(item.width ?? 0), height: round(height), fontName: (item.fontName ?? '').replace(/^g_d\d+_/, '') })
      }
      pages.push({ width: round(viewport.width), height: round(viewport.height), items })
      page.cleanup()
    }
    return { pages, openedWith }
  } finally {
    await doc.destroy().catch(() => undefined)
  }
}
