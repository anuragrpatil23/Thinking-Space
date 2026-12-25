import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { remapPathAfterMoveBlock } from '@/services/lego_blocks/units/vaultRelPathBlock'
import { getReadingInstallIdBlock } from '@/services/lego_blocks/units/storageKeyBlock'
import {
  parsePdfReadingPositionStoreBlock,
  pickNewerPdfReadingPositionBlock,
  readPdfReadingPositionStoreBlock,
  writePdfReadingPositionBlock,
  type PdfReadingPositionEntryBlock,
} from '@/services/lego_blocks/units/pdfReadingPositionBlock'
import {
  parseEpubReadingPositionBlock,
  readSharedEpubReadingPositionsBlock,
  writeEpubReadingPositionBlock,
  type EpubReadingPositionEntryBlock,
} from '@/services/lego_blocks/units/epubReaderBlock'

/* Carries reading positions, PDF and EPUB, between devices through the vault.
   Both kinds are in one file: a PDF's entry has a page, a book's a CFI.

   Layout — one file per install:

     .thinking-space/reading-positions/a3f1c2.json

   Each device only ever writes its own file, a copy of its local positions,
   and reads everyone's. Same reasoning as the per-install reading day files in
   thinkingspaceReadingBlock: one shared file rewritten by a Mac and an iPad is
   an iCloud conflict copy waiting to happen, and the losing device's positions
   are simply gone. Disjoint files cannot conflict; they merge on read, newest
   `at` per document.

   This is reading state, not a setting, which is why it is not a group in
   `preferences/ui.json`: that file is read-merge-written whole, and a value
   that changes every time someone turns a page would be racing every real
   preference in it.

   `.thinking-space/` is ignored by the vault watcher, so these writes do not
   wake a sync. */

const READING_POSITIONS_DIR_ORCH = '.thinking-space/reading-positions'
const INSTALL_FILE_PATTERN_ORCH = /^([0-9a-f]{6,})\.json$/
/* An install file iCloud has listed but not downloaded yet. */
const ICLOUD_PLACEHOLDER_PATTERN_ORCH = /^\.([0-9a-f]{6,}\.json)\.icloud$/

async function ensureReadingPositionsDirOrch(): Promise<void> {
  const fs = getVaultFS()
  let prefix = ''
  for (const segment of READING_POSITIONS_DIR_ORCH.split('/')) {
    prefix = prefix ? `${prefix}/${segment}` : segment
    try {
      if (!(await fs.exists(prefix))) await fs.mkdir(prefix)
    } catch {
      // Concurrent create or already-exists — fine.
    }
  }
}

/* What `parse` makes of every device's file, those it cannot read left out.
   Never throws: a vault that cannot be read just means the local copy is used. */
async function readEveryDeviceOrch<T>(parse: (raw: string) => T | null): Promise<T[]> {
  try {
    const fs = getVaultFS()
    if (!(await fs.exists(READING_POSITIONS_DIR_ORCH))) return []
    const listed = await fs.list(READING_POSITIONS_DIR_ORCH)

    const names = new Set<string>()
    for (const name of listed.files) {
      if (INSTALL_FILE_PATTERN_ORCH.test(name)) names.add(name)
      const placeholder = ICLOUD_PLACEHOLDER_PATTERN_ORCH.exec(name)
      if (placeholder) names.add(placeholder[1])
    }

    const entries = await Promise.all([...names].map(async (name) => {
      try {
        const raw = await fs.read(`${READING_POSITIONS_DIR_ORCH}/${name}`)
        return parse(raw)
      } catch {
        return null
      }
    }))

    return entries.filter(entry => entry !== null) as T[]
  } catch {
    return []
  }
}

/* The newest position any device has recorded for this file, or null. */
async function readRoamedOrch<T extends { at: number }>(parse: (raw: string) => T | null): Promise<T | null> {
  return (await readEveryDeviceOrch(parse)).reduce<T | null>((best, entry) => pickNewerPdfReadingPositionBlock(best, entry), null)
}

export function readRoamedPdfReadingPositionOrch(path: string): Promise<PdfReadingPositionEntryBlock | null> {
  return readRoamedOrch((raw) => parsePdfReadingPositionStoreBlock(raw)[path] ?? null)
}

export function readRoamedEpubReadingPositionOrch(path: string): Promise<EpubReadingPositionEntryBlock | null> {
  return readRoamedOrch((raw) => parseEpubReadingPositionBlock((JSON.parse(raw) as Record<string, unknown> | null)?.[path]))
}

/** A PDF or a book somebody was reading, and where they were. */
export interface LastReadDocumentOrch {
  path: string
  at: number
  /** A PDF's page. */
  page?: number
  /** How far through a book, 0-1. */
  fraction?: number
}

function documentsInOrch(raw: string): LastReadDocumentOrch[] {
  const pdfs = Object.entries(parsePdfReadingPositionStoreBlock(raw)).map(([path, { page, at }]) => ({ path, page, at }))
  const books = Object.entries((JSON.parse(raw) as Record<string, unknown> | null) ?? {}).flatMap(([path, value]) => {
    const entry = parseEpubReadingPositionBlock(value)
    return entry ? [{ path, fraction: entry.fraction, at: entry.at }] : []
  })
  return [...pdfs, ...books]
}

const ownPositionsOrch = () => JSON.stringify({ ...readSharedEpubReadingPositionsBlock(), ...readPdfReadingPositionStoreBlock() })

/* Left out only when the vault says for certain that the file is gone; one
   that is still in iCloud is there. */
async function isGoneOrch(path: string): Promise<boolean> {
  const fs = getVaultFS()
  try {
    return fs.isMissing ? await fs.isMissing(path) : !(await fs.exists(path))
  } catch {
    return false
  }
}

/** The PDFs and books read last, on any device, newest first; without those that are no longer in the vault. `folder`: only what is in it. */
export async function readLastReadDocumentsOrch(limit: number, folder = ''): Promise<LastReadDocumentOrch[]> {
  const newest = new Map<string, LastReadDocumentOrch>()
  for (const entry of [documentsInOrch(ownPositionsOrch()), ...await readEveryDeviceOrch(documentsInOrch)].flat()) {
    if (folder && !entry.path.startsWith(`${folder}/`)) continue
    if (entry.at > (newest.get(entry.path)?.at ?? 0)) newest.set(entry.path, entry)
  }
  const found: LastReadDocumentOrch[] = []
  for (const entry of [...newest.values()].sort((a, b) => b.at - a.at)) {
    if (found.length === limit) break
    if (!(await isGoneOrch(entry.path))) found.push(entry)
  }
  return found
}

// Serialized, and skipped when nothing changed since the last push, so a flush
// on every backgrounding costs a write only when the reader actually moved.
let pushChainOrch: Promise<void> = Promise.resolve()
let lastPushedOrch: string | null = null

/* Publish this device's positions for the others to read. */
export function pushReadingPositionsOrch(): Promise<void> {
  pushChainOrch = pushChainOrch.then(async () => {
    try {
      const serialized = ownPositionsOrch()
      if (serialized === lastPushedOrch) return
      await ensureReadingPositionsDirOrch()
      await getVaultFS().write(
        `${READING_POSITIONS_DIR_ORCH}/${getReadingInstallIdBlock()}.json`,
        serialized,
      )
      lastPushedOrch = serialized
    } catch (error) {
      console.warn('[pdfReadingPositionSyncOrch] push failed:', error)
    }
  })
  return pushChainOrch
}

/** Copies the places of what is in `raw` and moved, unless a newer one is known at the new path. True when some were. */
function followInOrch(raw: string, from: string, to: string): boolean {
  let isChanged = false
  const pdfs = readPdfReadingPositionStoreBlock()
  for (const [path, entry] of Object.entries(parsePdfReadingPositionStoreBlock(raw))) {
    const next = remapPathAfterMoveBlock(path, from, to)
    if (next === path || (pdfs[next]?.at ?? 0) >= entry.at) continue
    writePdfReadingPositionBlock(next, entry, entry.at)
    isChanged = true
  }
  const books = readSharedEpubReadingPositionsBlock()
  for (const [path, value] of Object.entries((JSON.parse(raw) as Record<string, unknown> | null) ?? {})) {
    const entry = parseEpubReadingPositionBlock(value)
    const next = remapPathAfterMoveBlock(path, from, to)
    if (!entry || next === path || (books[next]?.at ?? 0) >= entry.at) continue
    writeEpubReadingPositionBlock(next, entry.cfi, entry.fraction, entry.at)
    isChanged = true
  }
  return isChanged
}

/** After a file or folder moved: PDFs and books open where they were left. This device's places at once, before the
 *  open file comes up at its new path; then those only another device has. Each keeps its own time. */
export async function moveReadingPositionsOrch(from: string, to: string): Promise<void> {
  let isChanged = followInOrch(ownPositionsOrch(), from, to)
  for (const raw of await readEveryDeviceOrch(text => text)) {
    try {
      isChanged = followInOrch(raw, from, to) || isChanged
    } catch {
      // Not readable: left out, as everywhere here.
    }
  }
  if (isChanged) await pushReadingPositionsOrch()
}
