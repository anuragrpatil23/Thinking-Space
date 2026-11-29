import { bytesToBase64Block } from '@/services/lego_blocks/units/byteEncodingBlock'
import { plainLinkedErrorBlock } from '@/services/lego_blocks/units/linkedDocumentPathBlock'
import { mergeLinkedFolderRowsBlock } from '@/services/lego_blocks/units/linkedFolderRowsBlock'
import { IS_STATIC_WEB_BUILD_BLOCK } from '@/services/lego_blocks/units/staticWebBuildBlock'

// The renderer's way to look inside linked folders. In the desktop app they are
// folders on disk and main checks every path. A linked code folder can also be
// a GitHub repo (its id starts `github~`): always on the iPad, and on the
// desktop when no reachable folder has that repo's name. Pages never know
// which. There is no call here that launches a code file.

const NOT_HERE = 'Linked folders open in the desktop app.'
const isGithubFolderId = (folderId: string) => folderId.startsWith('github~')

export interface LinkedFolderRowOrch {
  id: string
  path: string
  kind: 'papers' | 'code'
  available: boolean
}

export type LinkedCodeEntryOrch =
  | { type: 'file'; size: number }
  | { type: 'folder'; folders: string[]; files: Array<{ name: string; size: number }> }

/** The GitHub source, or null where there is none: the static web build, which reaches no other host. */
export async function githubLinkedSourceOrch() {
  if (IS_STATIC_WEB_BUILD_BLOCK) return null
  return (await import('@/services/lego_blocks/integrations/githubRepoSourceBlock')).getGithubRepoSourceBlock()
}

async function github() {
  const source = await githubLinkedSourceOrch()
  if (!source) throw new Error(NOT_HERE)
  return source
}

/** Null where linked folders are not offered at all. */
export async function listLinkedFoldersOrch(): Promise<LinkedFolderRowOrch[] | null> {
  const api = window.electronAPI
  const source = await githubLinkedSourceOrch().catch(() => null)
  if (!api?.linkedFoldersList) return source?.list() ?? null
  const disk = await api.linkedFoldersList()
  if (!source) return disk
  // The repos the linked code folders were cloned from join the list on their own.
  const { findGithubReposFromLinkedFoldersBlock } = await import('@/services/lego_blocks/integrations/githubRepoSourceBlock')
  await findGithubReposFromLinkedFoldersBlock().catch(() => undefined)
  // Without a token GitHub cannot stand in for a folder, so the folder's own state is shown.
  const ready = await source.tokenHint().then(hint => hint.saved, () => false)
  return ready ? mergeLinkedFolderRowsBlock(disk, source.list()) : disk
}

export async function describeLinkedCodePathOrch(folderId: string, relPath: string): Promise<LinkedCodeEntryOrch> {
  if (isGithubFolderId(folderId)) return (await github()).describe(folderId, relPath)
  const api = window.electronAPI
  if (!api?.linkedFoldersCodeDescribe) throw new Error(NOT_HERE)
  return api.linkedFoldersCodeDescribe(folderId, relPath).catch((err) => { throw plainLinkedErrorBlock(err) })
}

export async function readLinkedCodeTextOrch(folderId: string, relPath: string): Promise<string> {
  if (isGithubFolderId(folderId)) return (await github()).readText(folderId, relPath, 'text')
  const api = window.electronAPI
  if (!api?.linkedFoldersCodeRead) throw new Error(NOT_HERE)
  return api.linkedFoldersCodeRead(folderId, relPath).catch((err) => { throw plainLinkedErrorBlock(err) })
}

/** A data file of a code folder (.jsonl, .json, .html), up to 16 MB. */
export async function readLinkedCodeDataOrch(folderId: string, relPath: string): Promise<string> {
  if (isGithubFolderId(folderId)) return (await github()).readText(folderId, relPath, 'data')
  const api = window.electronAPI
  if (!api?.linkedFoldersCodeReadData) throw new Error(NOT_HERE)
  return api.linkedFoldersCodeReadData(folderId, relPath).catch((err) => { throw plainLinkedErrorBlock(err) })
}

/** An image of a code folder, as base64. */
export async function readLinkedCodeImageOrch(folderId: string, relPath: string): Promise<string> {
  if (isGithubFolderId(folderId)) return bytesToBase64Block(await (await github()).readBytes(folderId, relPath, 'image'))
  const api = window.electronAPI
  if (!api?.linkedFoldersCodeReadBytes) throw new Error(NOT_HERE)
  return api.linkedFoldersCodeReadBytes(folderId, relPath).catch((err) => { throw plainLinkedErrorBlock(err) })
}

/**
 * Calls `onChange` when anything under a folder of a linked code folder changes
 * (a git pull, a new file). Returns the stop function; a no-op when the folder
 * cannot be watched. A GitHub repo tells of a new commit on its branch, and it
 * is asked when the app comes back to the front, never on a timer.
 */
export function watchLinkedCodeFolderOrch(folderId: string, relPath: string, onChange: () => void): () => void {
  if (isGithubFolderId(folderId)) return watchGithubRepoOrch(folderId, onChange)
  const api = window.electronAPI
  if (!api?.linkedFoldersCodeWatch || !api.onLinkedFoldersCodeChanged) return () => {}
  let watchId: string | null = null
  let stopped = false
  const unlisten = api.onLinkedFoldersCodeChanged((id) => { if (id === watchId) onChange() })
  api.linkedFoldersCodeWatch(folderId, relPath).then((id) => {
    if (stopped) void api.linkedFoldersCodeUnwatch?.(id)
    else watchId = id
  }).catch(() => {})
  return () => {
    stopped = true
    unlisten()
    if (watchId) void api.linkedFoldersCodeUnwatch?.(watchId)
  }
}

function watchGithubRepoOrch(folderId: string, onChange: () => void): () => void {
  let stop: (() => void) | null = null
  let stopped = false
  void githubLinkedSourceOrch().then((source) => {
    if (!source || stopped) return
    stop = source.watch(folderId, onChange)
  }).catch(() => undefined)
  return () => {
    stopped = true
    stop?.()
  }
}
