import { isElectron } from '@/services/lego_blocks/integrations/fsBlock'
import { decodeDocumentProblemBlock, DocumentProblemBlock, type DocumentOpenedWithBlock } from '@/services/lego_blocks/units/documentProblemBlock'
import type { PdfTextPagesBlock } from '@/services/lego_blocks/units/pdfTextPositionsBlock'
import type { SheetRowsBlock } from '@/services/lego_blocks/units/sheetRowsBlock'
import { getStoredVaultRoot } from '@/services/lego_blocks/units/storageKeyBlock'
import { insideTabDataFoldersBlock, tabDataFoldersBlock } from '@/services/lego_blocks/units/tabDataFoldersBlock'

// A personal tab's documents: the text of a PDF with positions, a
// spreadsheet's cells, a zip's files, each opened with the tab's saved
// passwords when it is protected. Desktop only: main reads each file in a
// sandboxed window (electron/src/lego_blocks/documentReaderWindowBlock.ts)
// and the passwords stay in main; the page learns only which label worked.
// A path must be inside the tab's folders (tabDataFoldersBlock.ts).

export type TabDocumentSourceBlock = { path: string } | { bytes: Uint8Array }
export interface TabDocumentOptionsBlock {
  /** 'saved': try no password, then each password this tab has saved. */
  passwords?: 'saved'
}
export type { DocumentOpenedWithBlock as TabDocumentOpenedWithBlock }

interface TabDocumentsBridge {
  tabDocumentRead(input: { tab: string; kind: 'pdf' | 'sheet' | 'zip'; vaultRoot?: string; path?: string; bytes?: Uint8Array; passwords?: 'saved' }): Promise<unknown>
  tabDocumentPasswords(tab: string): Promise<{ available: boolean; labels: string[] }>
  tabDocumentPasswordAdd(tab: string, label: string, value: string, verify?: { vaultRoot: string; path: string }): Promise<void>
  tabDocumentPasswordRemove(tab: string, label: string): Promise<void>
  tabDocumentPasswordImport(tab: string, vaultRoot: string, path: string, columns: { label: string; value: string }): Promise<{ added: number; skipped: number }>
}

function bridge(): TabDocumentsBridge | null {
  const api = isElectron() ? (window.electronAPI as unknown as Partial<TabDocumentsBridge> | undefined) : undefined
  return api?.tabDocumentRead ? (api as TabDocumentsBridge) : null
}

/** Whether documents can be read here: the desktop app only. */
export function canReadTabDocumentsOrch(): boolean {
  return bridge() !== null
}

function needBridge(): TabDocumentsBridge {
  const api = bridge()
  if (!api) throw new DocumentProblemBlock('not-desktop', 'Documents are read by the desktop app only.')
  return api
}

function vaultPath(tab: string, path: string): { vaultRoot: string; path: string } {
  const clean = insideTabDataFoldersBlock(tab, path)
  if (!clean) throw new DocumentProblemBlock('outside-tab', `"${path}" is not in one of this tab's folders (${tabDataFoldersBlock(tab).join(', ')}).`)
  return { vaultRoot: getStoredVaultRoot() ?? '', path: clean }
}

async function read(tab: string, kind: 'pdf' | 'sheet' | 'zip', source: TabDocumentSourceBlock, options: TabDocumentOptionsBlock): Promise<unknown> {
  const api = needBridge()
  const where = 'path' in source ? vaultPath(tab, source.path) : { bytes: source.bytes }
  try {
    return await api.tabDocumentRead({ tab, kind, ...where, passwords: options.passwords })
  } catch (error) {
    throw decodeDocumentProblemBlock(error)
  }
}

/**
 * Every piece of text in a PDF with its position (PDF units, y from the top,
 * as pdfplumber measures), page by page, exactly as pdf.js gives it. Throws a
 * DocumentProblemBlock whose `problem` says why it could not: 'needs-password',
 * 'unreadable', 'not-pdf', 'not-desktop', 'outside-tab'.
 */
export async function readTabPdfTextOrch(tab: string, source: TabDocumentSourceBlock, options: TabDocumentOptionsBlock = {}): Promise<PdfTextPagesBlock> {
  return read(tab, 'pdf', source, options) as Promise<PdfTextPagesBlock>
}

/** A spreadsheet's cells as stored (.xlsx, .xls, .csv; encrypted .xlsx too). Problems as for readTabPdfTextOrch, with 'not-sheet'. */
export async function readTabSheetOrch(tab: string, source: TabDocumentSourceBlock, options: TabDocumentOptionsBlock = {}): Promise<SheetRowsBlock> {
  return read(tab, 'sheet', source, options) as Promise<SheetRowsBlock>
}

/** The files in a zip (a path, or bytes such as a download's), unpacked in memory (nothing is written). Problems as for readTabPdfTextOrch, with 'not-zip' and 'too-large'. */
export async function readTabZipOrch(tab: string, source: string | TabDocumentSourceBlock, options: TabDocumentOptionsBlock = {}): Promise<{ name: string; bytes: Uint8Array }[]> {
  const result = await read(tab, 'zip', typeof source === 'string' ? { path: source } : source, options) as { members: { name: string; bytes: Uint8Array }[] }
  return result.members
}

// ── the tab's saved document passwords ──

/** Main's own words, without the "Error invoking remote method …: Error:" Electron puts in front. */
async function plainly<T>(work: Promise<T>): Promise<T> {
  try {
    return await work
  } catch (error) {
    const text = error instanceof Error ? error.message : String(error)
    throw new Error(text.replace(/^Error invoking remote method '[^']+': (?:Error: )?/, ''))
  }
}

export async function readTabDocumentPasswordsOrch(tab: string): Promise<{ available: boolean; labels: string[] }> {
  const api = bridge()
  if (!api) return { available: false, labels: [] }
  return plainly(api.tabDocumentPasswords(tab))
}

/** Save a password under a label. With `verifyWith`, it is saved only if it opens that (protected) file. */
export async function addTabDocumentPasswordOrch(tab: string, label: string, value: string, verifyWith?: { path: string }): Promise<void> {
  const api = needBridge()
  await plainly(api.tabDocumentPasswordAdd(tab, label, value, verifyWith ? vaultPath(tab, verifyWith.path) : undefined))
}

export async function removeTabDocumentPasswordOrch(tab: string, label: string): Promise<void> {
  await plainly(needBridge().tabDocumentPasswordRemove(tab, label))
}

/**
 * Bring passwords in from a spreadsheet the person keeps them in, once. The
 * desktop app reads the sheet itself, so the values never reach the page.
 * `columns` names the header of the label column and of the password column.
 * A label already saved is skipped, not replaced.
 */
export async function importTabDocumentPasswordsOrch(tab: string, sheetPath: string, columns: { label: string; value: string }): Promise<{ added: number; skipped: number }> {
  const api = needBridge()
  const where = vaultPath(tab, sheetPath)
  return plainly(api.tabDocumentPasswordImport(tab, where.vaultRoot, where.path, columns))
}
