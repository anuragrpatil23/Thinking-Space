import type { VaultStat } from '@/services/lego_blocks/integrations/fsBlock'
import { isLinkedDocumentPathBlock, parseLinkedDocumentPathBlock, type LinkedDocumentKindBlock } from '@/services/lego_blocks/units/linkedDocumentPathBlock'
import { IS_STATIC_WEB_BUILD_BLOCK } from '@/services/lego_blocks/units/staticWebBuildBlock'

// A linked code folder can be a GitHub repo: always outside the desktop app, and in it when no
// reachable folder has the repo's name. It is read through githubRepoSourceBlock under the
// code-folder rules (docs/contracts/SECURITY.md).
// These route the reads; every write is refused by the path check above.
export function remoteLinkedCodeTargetBlock(path: string): { folderId: string; relPath: string } | null {
  if (!isLinkedDocumentPathBlock(path)) return null
  const target = parseLinkedDocumentPathBlock(path)
  if (!target || target.kind !== 'code' || IS_STATIC_WEB_BUILD_BLOCK) throw new Error('Linked folders open in the desktop app.')
  return target
}

async function remoteLinkedCodeSourceBlock() {
  const source = (await import('@/services/lego_blocks/integrations/githubRepoSourceBlock')).getGithubRepoSourceBlock()
  if (!source) throw new Error('Linked folders open in the desktop app.')
  return source
}

/** A linked code folder that is a GitHub repo, on any platform. In the desktop app main still does the reading. */
export const isGithubLinkedTargetBlock = (target: { folderId: string; kind: LinkedDocumentKindBlock }) => target.kind === 'code' && target.folderId.startsWith('github~')

export const remoteLinkedCodeReadBlock = async (target: { folderId: string; relPath: string }) =>
  (await remoteLinkedCodeSourceBlock()).readText(target.folderId, target.relPath, 'text')
export const remoteLinkedCodeReadBytesBlock = async (target: { folderId: string; relPath: string }) =>
  (await remoteLinkedCodeSourceBlock()).readBytes(target.folderId, target.relPath, 'image')
export const remoteLinkedCodeStatBlock = async (target: { folderId: string; relPath: string }): Promise<VaultStat> =>
  (await remoteLinkedCodeSourceBlock()).stat(target.folderId, target.relPath)
