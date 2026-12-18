import * as pdfjs from 'pdfjs-dist'
import pdfWorkerSrc from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { encodeDocumentProblemBlock, type DocumentPasswordBlock } from '@/services/lego_blocks/units/documentProblemBlock'
import { readPdfTextPositionsBlock, type PdfJsLikeBlock } from '@/services/lego_blocks/units/pdfTextPositionsBlock'
import { readSheetRowsBlock } from '@/services/lego_blocks/units/sheetRowsBlock'
import { readZipMembersBlock } from '@/services/lego_blocks/units/zipMembersBlock'

// The entry of document-reader.html: the page inside the desktop app's hidden,
// sandboxed document reader window (electron/src/lego_blocks/documentReaderWindowBlock.ts).
// Main calls `readDocument` with a one-time token for the file's bytes and the
// passwords to try; the answer is plain data. Passwords stop here: the answer
// names the label of the one that worked, never its value.

pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerSrc

interface ReadRequest {
  kind: 'pdf' | 'sheet' | 'zip'
  token: string
  passwords: DocumentPasswordBlock[]
}

const toBase64 = (bytes: Uint8Array): string => {
  let text = ''
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(text)
}

async function readDocument(request: ReadRequest): Promise<{ result: unknown } | { error: string }> {
  try {
    const response = await fetch(`/__document/${encodeURIComponent(request.token)}`)
    if (!response.ok) throw new Error('The document was not handed over.')
    const bytes = new Uint8Array(await response.arrayBuffer())
    if (request.kind === 'pdf') {
      return { result: await readPdfTextPositionsBlock(pdfjs as unknown as PdfJsLikeBlock, bytes, request.passwords, { cMapUrl: './pdfjs/cmaps/', cMapPacked: true }) }
    }
    if (request.kind === 'sheet') return { result: readSheetRowsBlock(bytes, request.passwords) }
    const zip = await readZipMembersBlock(bytes, request.passwords)
    return { result: { openedWith: zip.openedWith, members: zip.members.map(member => ({ name: member.name, base64: toBase64(member.bytes) })) } }
  } catch (error) {
    return { error: encodeDocumentProblemBlock(error) }
  }
}

;(window as unknown as { readDocument: typeof readDocument }).readDocument = readDocument
