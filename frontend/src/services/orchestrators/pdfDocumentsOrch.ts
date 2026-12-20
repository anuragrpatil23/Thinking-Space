import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { decodeDocumentProblemBlock, type DocumentOpenedWithBlock } from '@/services/lego_blocks/units/documentProblemBlock'
import { getStoredVaultRoot } from '@/services/lego_blocks/units/storageKeyBlock'

export interface PdfDocumentDataOrch {
  path: string
  bytes: Uint8Array
  mtime: number
  ctime: number
  size: number
  /** For a protected PDF the desktop app unlocked: the label of the saved password that opened it ('none' when it needed none). */
  unlockedWith?: DocumentOpenedWithBlock
}

interface UnlockBridge {
  documentUnlockPdf?(input: { vaultRoot?: string; path: string; tab?: string }): Promise<{ bytes: Uint8Array; openedWith: DocumentOpenedWithBlock }>
}

const LATIN1 = new TextDecoder('latin1')

/** Whether a PDF is encrypted: its trailer names an /Encrypt dictionary (at the end, or at the start when linearized). */
export function pdfLooksEncryptedOrch(bytes: Uint8Array): boolean {
  const head = LATIN1.decode(bytes.subarray(0, 4096))
  const tail = LATIN1.decode(bytes.subarray(Math.max(0, bytes.length - 65536)))
  return head.includes('/Encrypt') || tail.includes('/Encrypt')
}

/**
 * A PDF in the vault, ready for the reader. A protected one is unlocked by the desktop app's
 * sealed document reader with the saved passwords (documents:unlockPdf): what comes back is an
 * unlocked copy and the label that worked, never a password. None works: a plain message.
 */
export async function readPdfDocumentOrch(path: string, options: { tab?: string } = {}): Promise<PdfDocumentDataOrch> {
  const fs = getVaultFS()
  const stat = await fs.stat(path)
  const bytes = await fs.readBytes(path)
  const data: PdfDocumentDataOrch = { path, bytes, mtime: stat.mtime, ctime: stat.ctime ?? stat.mtime, size: stat.size }
  const unlock = (typeof window !== 'undefined' ? (window.electronAPI as UnlockBridge | undefined) : undefined)?.documentUnlockPdf
  if (!unlock || !pdfLooksEncryptedOrch(bytes)) return data
  try {
    const unlocked = await unlock({ vaultRoot: getStoredVaultRoot() ?? undefined, path, tab: options.tab })
    return { ...data, bytes: unlocked.bytes, unlockedWith: unlocked.openedWith }
  } catch (error) {
    const problem = decodeDocumentProblemBlock(error)
    if (problem.problem === 'needs-password') {
      throw new Error('This PDF is protected, and none of the saved document passwords opens it. Save its password in the tab that reads these documents (it is kept only once it opens a file), then open it again.')
    }
    throw new Error(`This protected PDF could not be unlocked: ${problem.message}`)
  }
}
