import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import {
  pruneRevisionHistoryBlock,
  writeRevisionSnapshotBlock,
} from '@/services/lego_blocks/integrations/revisionHistoryBlock'
import { contentHashBlock } from '@/services/lego_blocks/units/contentHashBlock'
import {
  decodeGoogleDocDocumentBlock,
  encodeGoogleDocDocumentBlock,
} from '@/services/lego_blocks/integrations/googleDocDocumentCodecBlock'
import type { GoogleDocDocumentModelBlock } from '@/services/lego_blocks/units/googleDocDocumentSchemaBlock'
import { tellFileSavedBlock } from '@/services/lego_blocks/units/openFilesBlock'
import { VaultFileChangedError } from '@/services/lego_blocks/units/vaultFileChangedBlock'
import { bytesToUtf8Block } from '@/services/lego_blocks/units/byteEncodingBlock'

function isLikelyBinaryDocxBlock(path: string, bytes: Uint8Array): boolean {
  if (!/\.docx$/i.test(path)) return false
  return bytes.length >= 4
    && bytes[0] === 0x50
    && bytes[1] === 0x4b
    && bytes[2] === 0x03
    && bytes[3] === 0x04
}

export class GoogleDocDocumentConflictError extends Error {
  readonly code = 'GOOGLE_DOC_DOCUMENT_CONFLICT'
  readonly currentMtime: number
  readonly currentHash: string
  readonly currentDocument: GoogleDocDocumentModelBlock

  constructor(message: string, details: { currentMtime: number; currentHash: string; currentDocument: GoogleDocDocumentModelBlock }) {
    super(message)
    this.name = 'GoogleDocDocumentConflictError'
    this.currentMtime = details.currentMtime
    this.currentHash = details.currentHash
    this.currentDocument = details.currentDocument
  }
}

export async function readGoogleDocDocument(path: string): Promise<{
  path: string
  document: GoogleDocDocumentModelBlock
  mtime: number
  ctime: number
  size: number
  hash: string
}> {
  const fs = getVaultFS()
  const stat = await fs.stat(path)
  const bytes = await fs.readBytes(path)
  const isBinaryDocx = isLikelyBinaryDocxBlock(path, bytes)
  return {
    path,
    document: decodeGoogleDocDocumentBlock(path, {
      text: isBinaryDocx ? null : bytesToUtf8Block(bytes),
      isBinaryDocx,
    }),
    mtime: stat.mtime,
    ctime: stat.ctime ?? stat.mtime,
    size: stat.size,
    hash: contentHashBlock(bytes),
  }
}

function conflictBlock(path: string, mtime: number, bytes: Uint8Array): GoogleDocDocumentConflictError {
  const isBinaryDocx = isLikelyBinaryDocxBlock(path, bytes)
  return new GoogleDocDocumentConflictError('This file changed since you opened it. Reload latest content before saving.', {
    currentMtime: mtime,
    currentHash: contentHashBlock(bytes),
    currentDocument: decodeGoogleDocDocumentBlock(path, { text: isBinaryDocx ? null : bytesToUtf8Block(bytes), isBinaryDocx }),
  })
}

export async function saveGoogleDocDocument(params: {
  path: string
  document: GoogleDocDocumentModelBlock
  baseMtime: number
  baseHash?: string | null
}): Promise<{ output_path: string; revision_path: string | null; mtime: number; ctime: number; size: number; hash: string; document: GoogleDocDocumentModelBlock }> {
  if (params.document.isBinaryDocx) {
    throw new Error('Cannot overwrite a binary DOCX file with Google Doc metadata.')
  }

  const fs = getVaultFS()
  const currentStat = await fs.stat(params.path)
  const currentBytes = await fs.readBytes(params.path)
  const currentHash = contentHashBlock(currentBytes)
  // The same bytes under a newer date (iCloud) are not another version.
  if (params.baseHash ? currentHash !== params.baseHash : currentStat.mtime !== params.baseMtime) {
    throw conflictBlock(params.path, currentStat.mtime, currentBytes)
  }

  const encoded = encodeGoogleDocDocumentBlock(params.document, isLikelyBinaryDocxBlock(params.path, currentBytes) ? '' : bytesToUtf8Block(currentBytes))
  const nextBytes = encoded.bytes
  const nextHash = contentHashBlock(nextBytes)
  let revisionPath: string | null = null

  if (nextHash !== currentHash) {
    revisionPath = await writeRevisionSnapshotBlock(params.path, currentBytes)
  }

  await fs.writeBytes(params.path, nextBytes, { expected: currentBytes }).catch(async (error: unknown) => {
    if (!(error instanceof VaultFileChangedError) || error.isGone) throw error
    // Something else wrote it since the look above.
    throw conflictBlock(params.path, (await fs.stat(params.path)).mtime, await fs.readBytes(params.path))
  })
  if (revisionPath) {
    await pruneRevisionHistoryBlock(revisionPath).catch((error) => {
      console.warn('[googleDocDocumentsOrch] Failed to prune revision history:', error)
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
    document: decodeGoogleDocDocumentBlock(params.path, { text: encoded.text }),
  }
}
