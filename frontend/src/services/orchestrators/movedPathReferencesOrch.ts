import {
  getBacklinksForPathPrefix,
  getVaultFileIndexPaths,
  updateLinkSourcePaths,
  updateLinkTargets,
} from '@/services/lego_blocks/integrations/dbBlock'
import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { rewriteMovedPathsInMarkdownBlock } from '@/services/lego_blocks/integrations/movedPathLinksBlock'
import { setCachedFilePaths } from '@/services/lego_blocks/integrations/vaultNoteIndexerBlock'
import { normalizeLinkPathBlock } from '@/services/lego_blocks/units/linkPathBlock'
import { remapPathAfterMoveBlock } from '@/services/lego_blocks/units/vaultRelPathBlock'
import { syncSingleFile } from './vaultSyncOrch'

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

  // Query the link index to find only files that reference the moved path
  const backlinks = await getBacklinksForPathPrefix(normalizedSourcePath)
  const affectedFiles = [...new Set(backlinks.map(l => l.sourceFilePath))]

  if (affectedFiles.length === 0) {
    // Still update the link index paths even if no content rewriting needed
    await updateLinkTargets(normalizedSourcePath, normalizedTargetPath)
    await updateLinkSourcePaths(normalizedSourcePath, normalizedTargetPath)
    return { updatedFiles: 0 }
  }

  // Build candidate paths for link resolution (need pre-move paths)
  const notePaths = await getVaultFileIndexPaths()
  const candidatePathsBeforeMove = [...new Set(notePaths.map(path => remapPathAfterMoveBlock(path, normalizedTargetPath, normalizedSourcePath)))]

  const fs = getVaultFS()
  let updatedFiles = 0
  for (const filePath of affectedFiles) {
    let content: string
    try {
      content = await fs.read(filePath)
    } catch {
      continue
    }

    const rewritten = rewriteMovedPathsInMarkdownBlock(
      content,
      filePath,
      normalizedSourcePath,
      normalizedTargetPath,
      candidatePathsBeforeMove,
    )
    if (rewritten === content) continue

    await fs.write(filePath, rewritten)
    updatedFiles += 1
  }

  // Update the link index to reflect the path changes
  await updateLinkTargets(normalizedSourcePath, normalizedTargetPath)
  await updateLinkSourcePaths(normalizedSourcePath, normalizedTargetPath)

  // Re-index affected files to refresh their link records with new content, which leads to the new paths
  setCachedFilePaths(new Set(notePaths.map(path => remapPathAfterMoveBlock(path, normalizedSourcePath, normalizedTargetPath))))
  for (const filePath of affectedFiles) {
    await syncSingleFile(filePath).catch(() => {})
  }

  return { updatedFiles }
}
