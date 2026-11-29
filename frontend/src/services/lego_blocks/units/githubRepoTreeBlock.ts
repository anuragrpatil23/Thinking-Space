import { isBlockedLinkedCodeNameBlock, linkedCodePathPartsBlock, LINKED_CODE_GENERATED_FOLDERS_BLOCK } from '@/services/lego_blocks/units/linkedCodeRulesBlock'

// A GitHub repo seen as a linked code folder: its name, its id, and its file
// tree as GitHub lists it. Nothing here touches the network. A repo's id has no
// slash, so it fits where a desktop folder's id goes: `@linked-code/<id>/<path>`.

export interface GithubRepoBlock {
  owner: string
  repo: string
}

/** One file of a tree: `[path, blob sha, size in bytes]`. Kept as a tuple because a tree has thousands. */
export type GithubTreeFileBlock = [path: string, sha: string, size: number]

export type GithubTreeEntryBlock =
  | { type: 'file'; size: number; sha: string }
  | { type: 'folder'; folders: string[]; files: Array<{ name: string; size: number }> }

export interface GithubTreeIndexBlock {
  files: Map<string, { sha: string; size: number }>
  folders: Map<string, { folders: Set<string>; files: Array<{ name: string; size: number }> }>
}

const GITHUB_ID_PREFIX_BLOCK = 'github~'
const OWNER = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/
const REPO = /^[A-Za-z0-9._-]{1,100}$/
const SHA = /^[0-9a-f]{40}$/

/** `owner/repo`, or a github.com link to one. Null when it is neither. */
export function parseGithubRepoBlock(input: string): GithubRepoBlock | null {
  const text = input.trim().replace(/^(?:https?:\/\/)?(?:www\.)?github\.com\//i, '').replace(/\.git$/i, '').replace(/\/+$/, '')
  const parts = text.split('/')
  if (parts.length !== 2) return null
  const [owner, repo] = parts
  if (!OWNER.test(owner) || !REPO.test(repo) || repo === '.' || repo === '..') return null
  return { owner, repo }
}

export function githubFolderIdBlock(repo: GithubRepoBlock): string {
  return `${GITHUB_ID_PREFIX_BLOCK}${repo.owner}~${repo.repo}`
}

export function parseGithubFolderIdBlock(id: string): GithubRepoBlock | null {
  if (!id.startsWith(GITHUB_ID_PREFIX_BLOCK)) return null
  const rest = id.slice(GITHUB_ID_PREFIX_BLOCK.length)
  const cut = rest.indexOf('~')
  return cut <= 0 ? null : parseGithubRepoBlock(`${rest.slice(0, cut)}/${rest.slice(cut + 1)}`)
}

/** Shown where a desktop folder shows its path. Its last part is the repo's name, which is how records find it. */
export function githubFolderPathBlock(repo: GithubRepoBlock): string {
  return `github.com/${repo.owner}/${repo.repo}`
}

/**
 * The files of GitHub's tree listing. Only ordinary files are kept: a symlink
 * could point anywhere and a submodule is another repo. Malformed rows are dropped.
 */
export function githubTreeFilesBlock(rows: unknown): GithubTreeFileBlock[] {
  if (!Array.isArray(rows)) return []
  return rows.flatMap((raw): GithubTreeFileBlock[] => {
    const row = raw as { path?: unknown; mode?: unknown; type?: unknown; sha?: unknown; size?: unknown } | null
    if (!row || row.type !== 'blob' || (row.mode !== '100644' && row.mode !== '100755')) return []
    if (typeof row.path !== 'string' || typeof row.sha !== 'string' || !SHA.test(row.sha)) return []
    if (typeof row.size !== 'number' || !Number.isFinite(row.size) || row.size < 0) return []
    return [[row.path, row.sha, row.size]]
  })
}

export function githubTreeIndexBlock(files: GithubTreeFileBlock[]): GithubTreeIndexBlock {
  const index: GithubTreeIndexBlock = { files: new Map(), folders: new Map([['', { folders: new Set(), files: [] }]]) }
  const folderAt = (path: string) => {
    let folder = index.folders.get(path)
    if (!folder) {
      folder = { folders: new Set(), files: [] }
      index.folders.set(path, folder)
    }
    return folder
  }
  for (const [path, sha, size] of files) {
    const parts = path.split('/')
    index.files.set(path, { sha, size })
    folderAt(parts.slice(0, -1).join('/')).files.push({ name: parts[parts.length - 1], size })
    for (let depth = 1; depth < parts.length; depth += 1) {
      folderAt(parts.slice(0, depth - 1).join('/')).folders.add(parts[depth - 1])
      folderAt(parts.slice(0, depth).join('/'))
    }
  }
  return index
}

/** A path in the repo: a file's size, or one level of a folder. The same answer the desktop gives for a folder on disk. */
export function describeGithubTreePathBlock(index: GithubTreeIndexBlock, relPath: unknown): GithubTreeEntryBlock {
  const path = linkedCodePathPartsBlock(relPath).join('/')
  const file = index.files.get(path)
  if (file) return { type: 'file', size: file.size, sha: file.sha }
  const folder = index.folders.get(path)
  if (!folder) throw new Error('This path is not in the folder any more.')
  return {
    type: 'folder',
    folders: [...folder.folders].filter(name => !isBlockedLinkedCodeNameBlock(name) && !LINKED_CODE_GENERATED_FOLDERS_BLOCK.has(name)).sort(),
    files: folder.files.filter(entry => !isBlockedLinkedCodeNameBlock(entry.name)).sort((a, b) => a.name.localeCompare(b.name)),
  }
}
