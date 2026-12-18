// A record's link into a code repo, written `<repo>:<path inside the repo>`.
// The repo name matches a linked code folder by its folder name. A clash is
// reported, never settled by picking one. The main process still checks the path.

export interface CodeRepoRefBlock {
  raw: string
  repo: string
  path: string
}

export interface CodeRepoFolderBlock {
  id: string
  path: string
  kind: 'papers' | 'code'
  available: boolean
}

export type CodeRepoTargetBlock =
  | { status: 'linked'; folder: CodeRepoFolderBlock }
  | { status: 'not-linked' }
  | { status: 'unavailable'; folder: CodeRepoFolderBlock }
  | { status: 'clash'; paths: string[] }

export const codeRepoFolderNameBlock = (path: string) => path.replace(/\/+$/, '').split('/').pop() || path

export function parseCodeRepoRefBlock(raw: string): CodeRepoRefBlock | null {
  const match = /^([A-Za-z0-9][\w.-]*):(.+)$/.exec(raw.trim())
  if (!match) return null
  const path = match[2].trim().replace(/\/+$/, '')
  if (!path || path.startsWith('/') || path.includes('\\') || path.split('/').includes('..')) return null
  return { raw: raw.trim(), repo: match[1], path }
}

export function codeRepoTargetBlock(repo: string, folders: CodeRepoFolderBlock[]): CodeRepoTargetBlock {
  const named = folders.filter(folder => folder.kind === 'code' && codeRepoFolderNameBlock(folder.path) === repo)
  if (named.length === 0) return { status: 'not-linked' }
  if (named.length > 1) return { status: 'clash', paths: named.map(folder => folder.path) }
  return named[0].available ? { status: 'linked', folder: named[0] } : { status: 'unavailable', folder: named[0] }
}

/** Code folders that share a name, so Settings can say so. */
export function codeRepoClashesBlock(folders: CodeRepoFolderBlock[]): Set<string> {
  const code = folders.filter(folder => folder.kind === 'code')
  return new Set(code.filter(folder => code.some(other => other.id !== folder.id && codeRepoFolderNameBlock(other.path) === codeRepoFolderNameBlock(folder.path))).map(folder => folder.id))
}
