// The vault folders each personal tab may use for its files. A tab always
// has its own `personal-tabs/<id>`; it can declare more in its manifest
// (`dataFolders` in definePersonalTabBlock), such as a folder the person
// already keeps for that part of their life.
//
// The kit's file functions (tabFilesOrch.ts) refuse any path outside these
// folders. This is a guard against a tab's mistakes, not a sandbox: tabs run
// in the same renderer as the rest of the app (docs/contracts/SECURITY.md).
//
// A folder declared `indexed: false` is also kept out of the vault index
// (vaultSyncExclusionsBlock.ts), on every device, for as long as the tab is
// present: the declaration travels with the tab's code, not with one
// computer's settings.

export interface TabDataFolderBlock {
  /** Vault-relative, forward slashes, such as "Money/statements". */
  path: string
  /** False keeps the folder's files out of search, the graph and the hierarchy. Default true. */
  indexed?: boolean
}

const TAB_DATA_ROOT = 'personal-tabs'
const declared = new Map<string, TabDataFolderBlock[]>()

/**
 * A folder or file path inside the vault: relative, forward slashes, no
 * hidden parts, no climbing out. Returns the cleaned path, or null.
 */
export function cleanTabVaultPathBlock(path: string): string | null {
  if (typeof path !== 'string') return null
  const clean = path.trim().replace(/\/+$/, '')
  if (!clean || clean.startsWith('/') || clean.includes('\\') || /^[a-zA-Z]:/.test(clean)) return null
  if (clean.split('/').some(part => part === '' || part === '.' || part === '..' || part.startsWith('.'))) return null
  return clean
}

/** Why a manifest's `dataFolders` cannot be used, or null when it can. */
export function checkTabDataFoldersBlock(value: unknown): string | null {
  if (value === undefined) return null
  if (!Array.isArray(value)) return 'dataFolders must be a list, such as [{ path: "Money", indexed: false }].'
  for (const entry of value) {
    const folder = entry as Partial<TabDataFolderBlock> | null
    if (!folder || typeof folder !== 'object' || typeof folder.path !== 'string') return 'Each data folder needs a path.'
    if (!cleanTabVaultPathBlock(folder.path)) return `The data folder "${folder.path}" must be a folder inside the vault, such as "Money/statements".`
    if (folder.indexed !== undefined && typeof folder.indexed !== 'boolean') return `The data folder "${folder.path}" has an indexed value that is not true or false.`
  }
  return null
}

/** Record the folders a tab declared. Called once per tab when the app finds its tabs. */
export function registerTabDataFoldersBlock(tab: string, folders: TabDataFolderBlock[] = []): void {
  declared.set(tab, folders.map(folder => ({ path: cleanTabVaultPathBlock(folder.path)!, indexed: folder.indexed !== false })))
}

/** Every folder a tab may use: its own `personal-tabs/<id>` first, then the ones it declared. */
export function tabDataFoldersBlock(tab: string): string[] {
  return [`${TAB_DATA_ROOT}/${tab}`, ...(declared.get(tab) ?? []).map(folder => folder.path)]
}

/** The declared folders that are kept out of the vault index, across every tab. */
export function unindexedTabDataFoldersBlock(): string[] {
  const out = new Set<string>()
  for (const folders of declared.values()) for (const folder of folders) if (folder.indexed === false) out.add(folder.path)
  return [...out]
}

/** The cleaned path when it is inside one of the tab's folders; otherwise null. */
export function insideTabDataFoldersBlock(tab: string, path: string): string | null {
  const clean = cleanTabVaultPathBlock(path)
  if (!clean) return null
  return tabDataFoldersBlock(tab).some(folder => clean === folder || clean.startsWith(`${folder}/`)) ? clean : null
}

/** For tests: forget every declaration. */
export function resetTabDataFoldersBlock(): void {
  declared.clear()
}
