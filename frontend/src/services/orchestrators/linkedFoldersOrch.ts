import { bytesToBase64Block } from '@/services/lego_blocks/units/byteEncodingBlock'
import { plainLinkedErrorBlock } from '@/services/lego_blocks/units/linkedDocumentPathBlock'
import { IS_STATIC_WEB_BUILD_BLOCK } from '@/services/lego_blocks/units/staticWebBuildBlock'

// The renderer's way to look inside linked folders. In the desktop app they are
// folders on disk and main checks every path. Anywhere else (the iPad) a linked
// code folder is a GitHub repo, read through githubRepoSourceBlock under the
// same rules. There is no call here that launches a code file.

const NOT_HERE = 'Linked folders open in the desktop app.'

/** The GitHub source, or null where it is left out: the desktop app, which reads the disk, and the static web build. */
export async function githubLinkedSourceOrch() {
  if (window.electronAPI?.linkedFoldersList || IS_STATIC_WEB_BUILD_BLOCK) return null
  return (await import('@/services/lego_blocks/integrations/githubRepoSourceBlock')).getGithubRepoSourceBlock()
}

async function remoteOrThrow() {
  const source = await githubLinkedSourceOrch()
  if (!source) throw new Error(NOT_HERE)
  return source
}

export interface LinkedFolderRowOrch {
  id: string
  path: string
  kind: 'papers' | 'code'
  available: boolean
}

export type LinkedCodeEntryOrch =
  | { type: 'file'; size: number }
  | { type: 'folder'; folders: string[]; files: Array<{ name: string; size: number }> }

/** Null where linked folders are not offered at all. */
export async function listLinkedFoldersOrch(): Promise<LinkedFolderRowOrch[] | null> {
  const api = window.electronAPI
  if (api?.linkedFoldersList) return api.linkedFoldersList()
  return (await githubLinkedSourceOrch())?.list() ?? null
}

export async function describeLinkedCodePathOrch(folderId: string, relPath: string): Promise<LinkedCodeEntryOrch> {
  const api = window.electronAPI
  if (!api?.linkedFoldersCodeDescribe) return (await remoteOrThrow()).describe(folderId, relPath)
  return api.linkedFoldersCodeDescribe(folderId, relPath).catch((err) => { throw plainLinkedErrorBlock(err) })
}

export async function readLinkedCodeTextOrch(folderId: string, relPath: string): Promise<string> {
  const api = window.electronAPI
  if (!api?.linkedFoldersCodeRead) return (await remoteOrThrow()).readText(folderId, relPath, 'text')
  return api.linkedFoldersCodeRead(folderId, relPath).catch((err) => { throw plainLinkedErrorBlock(err) })
}

/** A data file of a code folder (.jsonl, .json, .html), up to 16 MB. */
export async function readLinkedCodeDataOrch(folderId: string, relPath: string): Promise<string> {
  const api = window.electronAPI
  if (!api?.linkedFoldersCodeReadData) return (await remoteOrThrow()).readText(folderId, relPath, 'data')
  return api.linkedFoldersCodeReadData(folderId, relPath).catch((err) => { throw plainLinkedErrorBlock(err) })
}

/** An image of a code folder, as base64. */
export async function readLinkedCodeImageOrch(folderId: string, relPath: string): Promise<string> {
  const api = window.electronAPI
  if (!api?.linkedFoldersCodeReadBytes) return bytesToBase64Block(await (await remoteOrThrow()).readBytes(folderId, relPath, 'image'))
  return api.linkedFoldersCodeReadBytes(folderId, relPath).catch((err) => { throw plainLinkedErrorBlock(err) })
}

/**
 * Calls `onChange` when anything under a folder of a linked code folder changes
 * (a git pull, a new file). Returns the stop function; a no-op when the folder
 * cannot be watched. A GitHub repo tells of a new commit on its branch, and it
 * is asked when the app comes back to the front, never on a timer.
 */
export function watchLinkedCodeFolderOrch(folderId: string, relPath: string, onChange: () => void): () => void {
  const api = window.electronAPI
  if (!api?.linkedFoldersCodeWatch || !api.onLinkedFoldersCodeChanged) return watchGithubRepoOrch(folderId, onChange)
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
