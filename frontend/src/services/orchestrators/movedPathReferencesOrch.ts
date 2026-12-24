import {
  getBacklinksForPathPrefix,
  getLinkingNotesUnderPath,
  getVaultAssetIndexRecords,
  getVaultFileIndexPaths,
  updateLinkSourcePaths,
  updateLinkTargets,
} from '@/services/lego_blocks/integrations/dbBlock'
import { getVaultFS, type VaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { rewriteMovedPathsInMarkdownBlock } from '@/services/lego_blocks/integrations/movedPathLinksBlock'
import { isCertainlyMissingBlock } from '@/services/lego_blocks/integrations/readIfThereBlock'
import { setCachedFilePaths } from '@/services/lego_blocks/integrations/vaultNoteIndexerBlock'
import { tellFailureBlock } from '@/services/lego_blocks/units/debugLogBlock'
import { normalizeLinkPathBlock } from '@/services/lego_blocks/units/linkPathBlock'
import { remapPathAfterMoveBlock } from '@/services/lego_blocks/units/vaultRelPathBlock'
import { syncSingleFile } from './vaultSyncOrch'

/** How long a note that has not been downloaded may take before it is told as not mended. */
const NOTE_COMES_WITHIN_MS = 10_000

/** A note's text; on the phone, an error when it does not come soon. What comes later is not written. */
async function readSoon(fs: VaultFS, path: string): Promise<string> {
  if (!fs.readAside) return fs.read(path)
  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('Not downloaded from iCloud yet')), NOTE_COMES_WITHIN_MS) })
  return Promise.race([fs.readAside(path), late]).finally(() => clearTimeout(timer))
}

/** After a file or folder moved: the notes that linked to it, and the link index, follow. */
export async function rewriteMovedPathReferencesOrch(
  sourcePath: string,
  targetPath: string,
): Promise<{ updatedFiles: number }> {
  const normalizedSourcePath = normalizeLinkPathBlock(sourcePath)
  const normalizedTargetPath = normalizeLinkPathBlock(targetPath)
  if (!normalizedSourcePath || !normalizedTargetPath || normalizedSourcePath === normalizedTargetPath) {
    return { updatedFiles: 0 }
  }

  // The notes that link to what moved, and those that moved: their `../` links lead from elsewhere now
  const [backlinks, moved] = await Promise.all([getBacklinksForPathPrefix(normalizedSourcePath), getLinkingNotesUnderPath(normalizedSourcePath)])
  const affectedFiles = [...new Set([...backlinks.map(l => l.sourceFilePath), ...moved])]

  if (affectedFiles.length === 0) {
    // Still update the link index paths even if no content rewriting needed
    await updateLinkTargets(normalizedSourcePath, normalizedTargetPath)
    await updateLinkSourcePaths(normalizedSourcePath, normalizedTargetPath)
    return { updatedFiles: 0 }
  }

  // Build candidate paths for link resolution (need pre-move paths)
  const notePaths = await getVaultFileIndexPaths()
  const candidatePathsBeforeMove = [...new Set(notePaths.map(path => remapPathAfterMoveBlock(path, normalizedTargetPath, normalizedSourcePath)))]
  const assets = moved.length > 0 ? await getVaultAssetIndexRecords() : []
  const filesBeforeMove = new Set([...candidatePathsBeforeMove, ...assets.map(({ path }) => remapPathAfterMoveBlock(path, normalizedTargetPath, normalizedSourcePath))])

  const fs = getVaultFS()
  let updatedFiles = 0
  const missed: string[] = []
  let reason: unknown = null
  const mend = async (filePath: string) => {
    // A note inside what moved is at its new place already
    const isNow = remapPathAfterMoveBlock(filePath, normalizedSourcePath, normalizedTargetPath)
    try {
      const content = await readSoon(fs, isNow)
      const rewritten = rewriteMovedPathsInMarkdownBlock(content, filePath, normalizedSourcePath, normalizedTargetPath, candidatePathsBeforeMove, filesBeforeMove)
      if (rewritten === content) return
      await fs.write(isNow, rewritten, { expected: content })
      updatedFiles += 1
    } catch (error) {
      // The index can name a note that is gone; that one has no links to mend
      if (await isCertainlyMissingBlock(fs, isNow).catch(() => false)) return
      missed.push(isNow)
      reason ??= error
    }
  }
  // On the phone several at once: one note iCloud has yet to bring must not make every other one wait
  const atOnce = fs.readAside ? 8 : 1
  for (let at = 0; at < affectedFiles.length; at += atOnce) await Promise.all(affectedFiles.slice(at, at + atOnce).map(mend))
  if (missed.length > 0) {
    const more = missed.length > 5 ? ` and ${missed.length - 5} more` : ''
    tellFailureBlock(`${normalizedSourcePath} is now ${normalizedTargetPath}, but these notes still link to the old name: ${missed.slice(0, 5).join(', ')}${more}.`, reason, 'Files')
  }

  // Update the link index to reflect the path changes
  await updateLinkTargets(normalizedSourcePath, normalizedTargetPath)
  await updateLinkSourcePaths(normalizedSourcePath, normalizedTargetPath)

  // Re-index affected files to refresh their link records with new content, which leads to the new paths
  setCachedFilePaths(new Set(notePaths.map(path => remapPathAfterMoveBlock(path, normalizedSourcePath, normalizedTargetPath))))
  // One that did not come is not asked for again here: the phone's own read would hold up every save until it does
  const left = fs.readAside ? new Set(missed) : null
  for (const filePath of affectedFiles) {
    if (left?.has(remapPathAfterMoveBlock(filePath, normalizedSourcePath, normalizedTargetPath))) continue
    await syncSingleFile(remapPathAfterMoveBlock(filePath, normalizedSourcePath, normalizedTargetPath)).catch(() => {})
  }

  return { updatedFiles }
}
