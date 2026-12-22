// The one seam through which a model drawing's or a training run's files are
// read. A folder is in the vault, or in a linked code folder
// (`@linked-code/<folder id>/<path>`); the loaders above never know which.
// Linked reads go through linkedFoldersOrch, so every rule of the linked-code
// contract holds here unchanged: read only, text up to 512 KB, data (.json,
// .jsonl) up to 16 MB, pictures as images, nothing binary. Nothing is written.

import { getFileContent, listFolderEntries } from '@/services/orchestrators/fileSystemOrch'
import { readImageDocumentOrch } from '@/services/orchestrators/imageDocumentsOrch'
import { describeLinkedCodePathOrch, githubLinkedSourceOrch, listLinkedFoldersOrch, readLinkedCodeDataOrch, readLinkedCodeImageOrch, readLinkedCodeTextOrch, type LinkedCodeEntryOrch, type LinkedFolderRowOrch } from '@/services/orchestrators/linkedFoldersOrch'
import { base64ToBytesBlock } from '@/services/lego_blocks/units/byteEncodingBlock'
import {
  DIAGRAM_LINKED_PREFIX_BLOCK,
  diagramReadKindBlock,
  isLinkedDiagramAddressBlock,
  parseDiagramAddressBlock,
} from '@/services/lego_blocks/units/diagramDataAddressBlock'
import { codeRepoTargetBlock, parseCodeRepoRefBlock, type CodeRepoRefBlock } from '@/services/lego_blocks/units/codeRepoRefBlock'
import { frontmatterValueBlock, splitFrontmatterBlock } from '@/services/lego_blocks/units/markdownPageBlock'

/**
 * The linked code folders, and the reads from them. In the app they are the
 * main process's (linkedFoldersOrch); `thinkspc` sets its own, which reads the
 * same folders from disk under the same rules (drawingCodeReposBlock).
 */
export interface DiagramCodeReposBlock {
  list(): Promise<LinkedFolderRowOrch[] | null>
  readText(folderId: string, path: string): Promise<string>
  readData(folderId: string, path: string): Promise<string>
  /** A picture, as base64. */
  readImage(folderId: string, path: string): Promise<string>
  describe(folderId: string, path: string): Promise<LinkedCodeEntryOrch>
  /** Whether a GitHub token is saved, for a repo read from GitHub; null when that is not known. */
  githubToken?(): Promise<boolean | null>
}

const NEEDS_TOKEN = 'The desktop app reads them from your disk, with no token. Here they can only be read from GitHub, which needs a GitHub token: add one in Settings ▸ Accounts.'

const APP_REPOS: DiagramCodeReposBlock = {
  list: listLinkedFoldersOrch,
  readText: readLinkedCodeTextOrch,
  readData: readLinkedCodeDataOrch,
  readImage: readLinkedCodeImageOrch,
  describe: describeLinkedCodePathOrch,
  githubToken: async () => (await githubLinkedSourceOrch())?.tokenHint().then(hint => hint.saved, () => null) ?? null,
}
let repos = APP_REPOS
/** Read code folders some other way than the app's: for the command line only. */
export function setDiagramCodeReposBlock(next: DiagramCodeReposBlock | null): void {
  repos = next ?? APP_REPOS
  resolved.clear()
}

/** A file as text; null when it is missing, refused or too large for its kind. */
export async function readDiagramTextOrch(address: string): Promise<string | null> {
  const at = parseDiagramAddressBlock(address)
  if (!at) return null
  if (at.kind === 'vault') return getFileContent(at.path).then(file => file.content).catch(() => null)
  const kind = diagramReadKindBlock(at.path)
  if (kind === 'image') return null
  return (kind === 'data' ? repos.readData(at.folderId, at.path) : repos.readText(at.folderId, at.path)).catch(() => null)
}

/**
 * A file's bytes. In the vault any file; in a linked code folder only a
 * picture, because the linked-code rules carry no other binary file.
 */
export async function readDiagramBytesOrch(address: string): Promise<{ bytes: Uint8Array; mime: string } | null> {
  const at = parseDiagramAddressBlock(address)
  if (!at) return null
  if (at.kind === 'vault') return readImageDocumentOrch(at.path).then(doc => ({ bytes: Uint8Array.from(doc.bytes), mime: doc.mime }), () => null)
  if (diagramReadKindBlock(at.path) !== 'image') return null
  const ext = at.path.slice(at.path.lastIndexOf('.') + 1).toLowerCase()
  return repos.readImage(at.folderId, at.path).then(base64 => ({ bytes: base64ToBytesBlock(base64), mime: `image/${ext === 'jpg' ? 'jpeg' : ext}` }), () => null)
}

/** The names in a folder; empty when it is missing or cannot be listed. */
export async function listDiagramFolderOrch(address: string): Promise<{ folders: string[]; files: string[] }> {
  const at = parseDiagramAddressBlock(address)
  if (!at) return { folders: [], files: [] }
  if (at.kind === 'vault') return listFolderEntries(at.path).then(entries => ({ folders: entries.folders, files: entries.files }), () => ({ folders: [], files: [] }))
  return repos.describe(at.folderId, at.path).then(
    entry => entry.type === 'folder' ? { folders: entry.folders.slice().sort(), files: entry.files.map(file => file.name).sort() } : { folders: [], files: [] },
    () => ({ folders: [], files: [] }),
  )
}

const baseOf = (path: string): string => path.slice(path.lastIndexOf('/') + 1)

/**
 * The place in a code repo that a vault folder's own page names, or null. The
 * page is the one named after its folder (`gpt-2/gpt-2.md`), and the line is
 * the research pages' own: `code: "<repo>:<path inside the repo>"` in its
 * front matter, the repo by its name, never by a path on this machine.
 */
export async function diagramFolderCodeRefOrch(folder: string): Promise<CodeRepoRefBlock | null> {
  if (isLinkedDiagramAddressBlock(folder)) return null
  const page = `${baseOf(folder)}.md`
  // the folder is listed first, so a folder with no page costs no failed read
  const { files } = await listFolderEntries(folder).catch(() => ({ files: [] as string[] }))
  if (!files.includes(page)) return null
  const text = await getFileContent(`${folder}/${page}`).then(file => file.content, () => null)
  const code = text === null ? null : frontmatterValueBlock(splitFrontmatterBlock(text).frontmatter, 'code')
  return code ? parseCodeRepoRefBlock(code) : null
}

/** Whether this is the desktop app, where a linked folder is a folder on disk. */
const hasDiskLinkedFolders = (): boolean => typeof window !== 'undefined' && Boolean(window.electronAPI?.linkedFoldersList)

/**
 * Why a file that a folder needs could not be read from the code repo its data
 * is in, in plain words with what would fix it; null when the folder's data is
 * in the vault itself (the file is then simply not there) or the file reads.
 * A loader asks this when its first file comes back empty, so a page says
 * where the files are and why they are out of reach, never "there is none".
 */
export async function diagramDataUnreadOrch(folder: string, file: string): Promise<Error | null> {
  const at = parseDiagramAddressBlock(await resolveDiagramFolderOrch(folder))
  if (!at || at.kind !== 'linked') return null
  const path = at.path ? `${at.path}/${file}` : file
  const reason = await (diagramReadKindBlock(path) === 'data' ? repos.readData(at.folderId, path) : repos.readText(at.folderId, path))
    .then(() => null, (error: unknown) => String((error as Error)?.message ?? error))
  if (reason === null) return null
  const ref = await diagramFolderCodeRefOrch(folder)
  const where = ref ? `The files of ${baseOf(folder)} are kept in the ${ref.repo} repo (${ref.path}), not in the vault` : `The files of ${baseOf(folder)} are in a linked code folder (${at.path})`
  // the web page and the iPad read the repo from GitHub, and a private one only with a token
  if (at.folderId.startsWith('github~') && await repos.githubToken?.() === false) {
    return new Error(`${where}. ${NEEDS_TOKEN}`)
  }
  const fix = at.folderId.startsWith('github~')
    ? 'This device reads the repo from GitHub, so the files have to be committed and pushed there. Or open it in the desktop app.'
    : 'Check that the folder is in the repo on this machine.'
  return new Error(`${where}, and ${file} could not be read there: ${reason} ${fix}`)
}

const resolved = new Map<string, Promise<string>>()
/**
 * Where a folder's data really is. A vault folder whose page names a place in
 * a code repo (`code: "Learn-AI:<path>"`) has its data there, in the linked
 * code folder of that name, found the way the research pages find a repo; any
 * other folder is its own data. A named repo that cannot be read is said, by
 * name, and nothing else is read in its place. Kept for the visit.
 */
export function resolveDiagramFolderOrch(folder: string): Promise<string> {
  if (isLinkedDiagramAddressBlock(folder)) return Promise.resolve(folder)
  let found = resolved.get(folder)
  if (!found) {
    found = diagramFolderCodeRefOrch(folder).then(async ref => {
      if (!ref) return folder
      const rows = await repos.list()
      const where = `The files of ${baseOf(folder)} are kept in the ${ref.repo} repo (${ref.path}), not in the vault`
      // no linked folders at all: the web page, which reaches nothing but its own address
      if (!rows) throw new Error(`${where}, and this web page can't read a code repo. Open it in the desktop app.`)
      const target = codeRepoTargetBlock(ref.repo, rows)
      if (target.status === 'linked') return `${DIAGRAM_LINKED_PREFIX_BLOCK}${target.folder.id}/${ref.path}`
      if (target.status === 'clash') throw new Error(`${where}, and two linked folders are named ${ref.repo}, so it can't be read. Remove one of them in Settings.`)
      if (target.status === 'unavailable') throw new Error(`${where}, and ${ref.repo} can't be reached right now. Its drive may not be mounted.`)
      throw new Error(hasDiskLinkedFolders()
        ? `${where}, and ${ref.repo} isn't linked as a code folder yet. Add its folder as a code folder in Settings.`
        : `${where}, and ${ref.repo} isn't among the repos this device reads from GitHub. ${NEEDS_TOKEN} Then add ${ref.repo} to the GitHub repos in Settings.`)
    })
    found.catch(() => resolved.delete(folder))
    resolved.set(folder, found)
  }
  return found
}
