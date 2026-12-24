import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import {
  pruneRevisionHistoryBlock,
  writeRevisionSnapshotBlock,
} from '@/services/lego_blocks/integrations/revisionHistoryBlock'
import { VaultFileChangedError } from '@/services/lego_blocks/units/vaultFileChangedBlock'
import { tellFileSavedBlock } from '@/services/lego_blocks/units/openFilesBlock'
import { contentHashBlock } from '@/services/lego_blocks/units/contentHashBlock'
import {
  decodeTableDocumentBlock,
  encodeTableDocumentBlock,
} from '@/services/lego_blocks/integrations/tableDocumentCodecBlock'
import type { TableDocumentBlock } from '@/services/lego_blocks/units/tableDocumentSchemaBlock'
import {
  bytesToUtf8Block,
  utf8ToBytesBlock,
} from '@/services/lego_blocks/units/byteEncodingBlock'

export class TableDocumentConflictError extends Error {
  readonly code = 'TABLE_DOCUMENT_CONFLICT'
  readonly currentMtime: number
  readonly currentHash: string
  readonly currentDocument: TableDocumentBlock

  constructor(message: string, details: { currentMtime: number; currentHash: string; currentDocument: TableDocumentBlock }) {
    super(message)
    this.name = 'TableDocumentConflictError'
    this.currentMtime = details.currentMtime
    this.currentHash = details.currentHash
    this.currentDocument = details.currentDocument
  }
}

async function readRawBytesBlock(path: string): Promise<Uint8Array> {
  const fs = getVaultFS()
  if (/\.xlsx$/i.test(path)) return fs.readBytes(path)
  const text = await fs.read(path)
  return utf8ToBytesBlock(text)
}

async function writeRawBytesBlock(path: string, bytes: Uint8Array, expected: Uint8Array): Promise<void> {
  const fs = getVaultFS()
  if (/\.xlsx$/i.test(path)) {
    await fs.writeBytes(path, bytes, { expected })
    return
  }
  const wholeText = (from: Uint8Array) => new TextDecoder('utf-8', { ignoreBOM: true }).decode(from)
  await fs.write(path, wholeText(bytes), { expected: wholeText(expected) })
}

export async function readTableDocument(path: string): Promise<{
  path: string
  document: TableDocumentBlock
  mtime: number
  ctime: number
  size: number
  hash: string
}> {
  const fs = getVaultFS()
  const stat = await fs.stat(path)
  const bytes = await readRawBytesBlock(path)
  return {
    path,
    document: decodeTableDocumentBlock(path, {
      text: /\.xlsx$/i.test(path) ? null : bytesToUtf8Block(bytes),
      bytes,
    }),
    mtime: stat.mtime,
    ctime: stat.ctime ?? stat.mtime,
    size: stat.size,
    hash: contentHashBlock(bytes),
  }
}

function tableConflictBlock(path: string, mtime: number, bytes: Uint8Array): TableDocumentConflictError {
  return new TableDocumentConflictError('This table changed since you opened it. Reload latest content before saving.', {
    currentMtime: mtime,
    currentHash: contentHashBlock(bytes),
    currentDocument: decodeTableDocumentBlock(path, { text: /\.xlsx$/i.test(path) ? null : bytesToUtf8Block(bytes), bytes }),
  })
}

export async function saveTableDocument(params: {
  path: string
  document: TableDocumentBlock
  baseMtime: number
  baseHash?: string | null
}): Promise<{ output_path: string; revision_path: string | null; mtime: number; ctime: number; size: number; hash: string; document: TableDocumentBlock }> {
  const fs = getVaultFS()
  const currentStat = await fs.stat(params.path)
  const currentBytes = await readRawBytesBlock(params.path)
  const currentHash = contentHashBlock(currentBytes)
  const mtimeChanged = currentStat.mtime !== params.baseMtime
  const hashProvided = typeof params.baseHash === 'string' && params.baseHash.length > 0
  const hashChanged = hashProvided ? currentHash !== params.baseHash : false

  // The same bytes under a newer date (iCloud) are not another version.
  if (hashProvided ? hashChanged : mtimeChanged) {
    throw tableConflictBlock(params.path, currentStat.mtime, currentBytes)
  }

  const encoded = encodeTableDocumentBlock(params.path, params.document, currentBytes)
  const nextBytes = encoded.bytes ?? utf8ToBytesBlock(encoded.text ?? '')
  const nextHash = contentHashBlock(nextBytes)
  let revisionPath: string | null = null

  if (nextHash !== currentHash) {
    revisionPath = await writeRevisionSnapshotBlock(
      params.path,
      /\.xlsx$/i.test(params.path) ? currentBytes : bytesToUtf8Block(currentBytes),
    )
  }

  await writeRawBytesBlock(params.path, nextBytes, currentBytes).catch(async (error: unknown) => {
    if (!(error instanceof VaultFileChangedError) || error.isGone) throw error
    // Something else wrote it since the look above.
    throw tableConflictBlock(params.path, (await fs.stat(params.path)).mtime, await readRawBytesBlock(params.path))
  })
  if (revisionPath) {
    await pruneRevisionHistoryBlock(revisionPath).catch((error) => {
      console.warn('[tableDocumentsOrch] Failed to prune revision history:', error)
    })
  }
  const savedStat = await fs.stat(params.path)
  tellFileSavedBlock(params.path)
  return {
    output_path: params.path,
    revision_path: revisionPath,
    mtime: savedStat.mtime,
    ctime: savedStat.ctime ?? savedStat.mtime,
    size: savedStat.size,
    hash: nextHash,
    // Read back from what was written: the next save compares with this file.
    document: decodeTableDocumentBlock(params.path, { text: encoded.text, bytes: nextBytes }),
  }
}
