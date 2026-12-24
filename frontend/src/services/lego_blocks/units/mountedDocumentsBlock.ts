import { remapPathAfterMoveBlock } from '@/services/lego_blocks/units/vaultRelPathBlock'

// The notes kept loaded in the document stage: the one shown and the last few
// before it, so going back to one is instant and keeps its place. Oldest first.
// Every change gives back the same list when nothing changed, so nothing draws.

export interface MountedDocumentBlock {
  path: string
  /** How it was first opened. It stays: the open note keeps its own mode from there. */
  initialMode: 'view' | 'edit'
}

const MAX_MOUNTED_DOCUMENTS = 3

export function mountDocumentBlock(
  documents: MountedDocumentBlock[],
  path: string,
  initialMode: MountedDocumentBlock['initialMode'],
): MountedDocumentBlock[] {
  if (documents.some(document => document.path === path)) return documents
  return [...documents, { path, initialMode }].slice(-MAX_MOUNTED_DOCUMENTS)
}

/** Without `path`, and without what was in it when it was a folder. */
export function unmountDocumentsBlock(documents: MountedDocumentBlock[], path: string): MountedDocumentBlock[] {
  const left = documents.filter(document => !isSameOrInsideBlock(document.path, path))
  return left.length === documents.length ? documents : left
}

/** After `fromPath`, a file or a folder, became `toPath`. Those that were `edited` open in the editor again. */
export function moveMountedDocumentsBlock(documents: MountedDocumentBlock[], fromPath: string, toPath: string, edited: string[] = []): MountedDocumentBlock[] {
  if (!documents.some(document => isSameOrInsideBlock(document.path, fromPath))) return documents
  const moved: MountedDocumentBlock[] = []
  for (const document of documents) {
    const path = remapPathAfterMoveBlock(document.path, fromPath, toPath)
    if (!moved.some(other => other.path === path)) moved.push(path === document.path ? document : { path, initialMode: edited.includes(document.path) ? 'edit' : 'view' })
  }
  return moved
}

export function isSameOrInsideBlock(path: string, folderPath: string): boolean {
  return path === folderPath || path.startsWith(`${folderPath}/`)
}
