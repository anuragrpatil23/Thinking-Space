import { DocumentProblemBlock, type DocumentOpenedWithBlock, type DocumentPasswordBlock } from './documentProblemBlock'

// A password-protected PDF made into one that opens without a password, so the app's own reader
// can show it. Runs only inside the sandboxed document reader window (documentReaderMain.ts),
// where the saved passwords are; what leaves is the unlocked copy and the label of the password
// that worked, never a password (docs/contracts/SECURITY.md, "Tab documents").
//
// qpdf (WebAssembly) does the work in its in-memory file system: `--decrypt`, first with no
// password (a file protected only against editing), then with each saved one, until one exits
// 0 or 3 (3 is "done, with warnings"). A fresh qpdf each try: its main is run once per instance.

export interface QpdfInstanceBlock {
  callMain: (args: string[]) => number
  FS: { writeFile: (path: string, data: Uint8Array) => void; readFile: (path: string) => Uint8Array }
}

export type QpdfFactoryBlock = () => Promise<QpdfInstanceBlock>

// The options qpdf's module is made with. qpdf-wasm 0.3.1 has no instantiateWasm
// hook: it fetches its own binary, from locateFile('qpdf.wasm') or else
// '<script dir>/qpdf.wasm'. A build gives the file a hashed name, so locateFile
// must name it, or the fetch finds nothing.
export function qpdfModuleOptionsBlock(wasmUrl: string): object {
  return { noInitialRun: true, print: () => {}, printErr: () => {}, locateFile: () => wasmUrl }
}

const IN = '/in.pdf'
const OUT = '/out.pdf'

async function decryptOnce(createQpdf: QpdfFactoryBlock, bytes: Uint8Array, password: string | null): Promise<Uint8Array | null> {
  const qpdf = await createQpdf()
  qpdf.FS.writeFile(IN, bytes)
  let code: number
  try {
    code = qpdf.callMain([...(password === null ? [] : [`--password=${password}`]), '--decrypt', IN, OUT])
  } catch {
    return null
  }
  if (code !== 0 && code !== 3) return null
  try {
    return qpdf.FS.readFile(OUT)
  } catch {
    return null
  }
}

/** The PDF without its encryption, and which password opened it. Throws `needs-password` when none does. */
export async function unlockPdfBlock(
  createQpdf: QpdfFactoryBlock,
  bytes: Uint8Array,
  passwords: DocumentPasswordBlock[],
): Promise<{ bytes: Uint8Array; openedWith: DocumentOpenedWithBlock }> {
  const plain = await decryptOnce(createQpdf, bytes, null)
  if (plain) return { bytes: plain, openedWith: 'none' }
  for (const password of passwords) {
    const unlocked = await decryptOnce(createQpdf, bytes, password.value)
    if (unlocked) return { bytes: unlocked, openedWith: { label: password.label } }
  }
  throw new DocumentProblemBlock('needs-password', passwords.length ? 'None of the saved passwords opens this PDF.' : 'This PDF is protected by a password, and none is saved.')
}
