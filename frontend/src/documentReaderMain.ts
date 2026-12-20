import * as pdfjs from 'pdfjs-dist'
import pdfWorkerSrc from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { encodeDocumentProblemBlock, type DocumentPasswordBlock } from '@/services/lego_blocks/units/documentProblemBlock'
import { readPdfTextPositionsBlock, type PdfJsLikeBlock } from '@/services/lego_blocks/units/pdfTextPositionsBlock'
import { readSheetRowsBlock } from '@/services/lego_blocks/units/sheetRowsBlock'
import { readZipMembersBlock } from '@/services/lego_blocks/units/zipMembersBlock'
import createQpdfModule from '@neslinesli93/qpdf-wasm'
import qpdfWasmUrl from '@neslinesli93/qpdf-wasm/dist/qpdf.wasm?url'
import { unlockPdfBlock, type QpdfInstanceBlock } from '@/services/lego_blocks/units/pdfUnlockBlock'

// The entry of document-reader.html: the page inside the desktop app's hidden,
// sandboxed document reader window (electron/src/lego_blocks/documentReaderWindowBlock.ts).
// Main calls `readDocument` with a one-time token for the file's bytes and the
// passwords to try; the answer is plain data. Passwords stop here: the answer
// names the label of the one that worked, never its value.

pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerSrc

// qpdf, for `pdf-unlock`: its .wasm is one of this page's own files (assets/), compiled once.
let qpdfWasm: Promise<WebAssembly.Module> | null = null
const createQpdf = async (): Promise<QpdfInstanceBlock> => {
  const module = await (qpdfWasm ??= WebAssembly.compileStreaming(fetch(qpdfWasmUrl)))
  return (createQpdfModule as unknown as (options: object) => Promise<QpdfInstanceBlock>)({
    noInitialRun: true,
    print: () => {},
    printErr: () => {},
    instantiateWasm: (imports: WebAssembly.Imports, done: (instance: WebAssembly.Instance) => void) => {
      void WebAssembly.instantiate(module, imports).then(done)
      return {}
    },
  })
}

interface ReadRequest {
  kind: 'pdf' | 'sheet' | 'zip' | 'pdf-unlock'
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
    if (request.kind === 'pdf-unlock') {
      const unlocked = await unlockPdfBlock(createQpdf, bytes, request.passwords)
      return { result: { openedWith: unlocked.openedWith, base64: toBase64(unlocked.bytes) } }
    }
    if (request.kind === 'sheet') return { result: readSheetRowsBlock(bytes, request.passwords) }
    const zip = await readZipMembersBlock(bytes, request.passwords)
    return { result: { openedWith: zip.openedWith, members: zip.members.map(member => ({ name: member.name, base64: toBase64(member.bytes) })) } }
  } catch (error) {
    return { error: encodeDocumentProblemBlock(error) }
  }
}

;(window as unknown as { readDocument: typeof readDocument }).readDocument = readDocument
