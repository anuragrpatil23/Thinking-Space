// The vault folders each personal tab may use for its files. A tab always
// has its own `personal-tabs/<id>`; it can declare more in its manifest
// (`dataFolders` in definePersonalTabBlock), such as a folder the person
// already keeps for that part of their life.
//
// The kit's file functions (tabFilesOrch.ts) refuse any path outside these
// folders. This is a guard against a tab's mistakes, not a sandbox: tabs run
// in the same renderer as the rest of the app (docs/contracts/SECURITY.md).
//
// The person can give a tab more folders in Settings (the tab's page under "Your tabs"). Those
// are kept in the vault at `personal-tabs/_granted/<id>.json` (tabFolderGrantsOrch.ts), where no
// tab's folders reach: a tab's code cannot give itself a folder. They follow the same rules.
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
  /** In a folder that is not indexed: which of its files are notes all the same, such as `['letters/*.md']` (vaultSyncExclusionsBlock.ts). */
  notes?: string[]
}

const TAB_DATA_ROOT = 'personal-tabs'
/** Where the folders the person gave each tab are kept. Inside no tab's folders. */
export const TAB_FOLDER_GRANTS_ROOT_BLOCK = `${TAB_DATA_ROOT}/_granted`
const declared = new Map<string, TabDataFolderBlock[]>()
const granted = new Map<string, TabDataFolderBlock[]>()

/** A folder a tab may not be given: the tabs' own area, where every tab's code and data and the grants live. */
const reservedFolder = (clean: string) => clean === TAB_DATA_ROOT || clean.startsWith(`${TAB_DATA_ROOT}/`)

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
    const clean = cleanTabVaultPathBlock(folder.path)
    if (!clean) return `The data folder "${folder.path}" must be a folder inside the vault, such as "Money/statements".`
    if (reservedFolder(clean)) return `The data folder "${folder.path}" is inside personal-tabs/, which holds every tab's own folder; the tab's own is given already.`
    if (folder.indexed !== undefined && typeof folder.indexed !== 'boolean') return `The data folder "${folder.path}" has an indexed value that is not true or false.`
    if (folder.notes !== undefined && (!Array.isArray(folder.notes) || !folder.notes.every(pattern => typeof pattern === 'string' && pattern))) return `The data folder "${folder.path}" has notes that are not a list of patterns, such as ["letters/*.md"].`
  }
  return null
}

const recorded = (folder: TabDataFolderBlock): TabDataFolderBlock =>
  ({ path: cleanTabVaultPathBlock(folder.path)!, indexed: folder.indexed !== false, ...(folder.notes ? { notes: folder.notes } : {}) })

/** Record the folders a tab declared. Called once per tab when the app finds its tabs. */
export function registerTabDataFoldersBlock(tab: string, folders: TabDataFolderBlock[] = []): void {
  declared.set(tab, folders.map(recorded))
}

/** Record the folders the person gave a tab in Settings (already checked by checkTabDataFoldersBlock). */
export function registerGrantedTabFoldersBlock(tab: string, folders: TabDataFolderBlock[]): void {
  granted.set(tab, folders.map(recorded))
}

/** The folders a tab's manifest names, as recorded. */
export function declaredTabFoldersBlock(tab: string): TabDataFolderBlock[] {
  return declared.get(tab) ?? []
}

/** The folders the person gave a tab, as recorded. */
export function grantedTabFoldersBlock(tab: string): TabDataFolderBlock[] {
  return granted.get(tab) ?? []
}

/** Every folder a tab may use: its own `personal-tabs/<id>` first, then the ones it declared, then the ones it was given. */
export function tabDataFoldersBlock(tab: string): string[] {
  return [`${TAB_DATA_ROOT}/${tab}`, ...declaredTabFoldersBlock(tab).map(folder => folder.path), ...grantedTabFoldersBlock(tab).map(folder => folder.path)]
}

/** The declared and given folders that are kept out of the vault index, across every tab. */
export function unindexedTabDataFoldersBlock(): string[] {
  const out = new Set<string>()
  for (const map of [declared, granted]) for (const folders of map.values()) for (const folder of folders) if (folder.indexed === false) out.add(folder.path)
  return [...out]
}

/** The patterns of the notes inside a folder that is kept out of the index. */
export function notesInTabDataFolderBlock(path: string): string[] {
  return [...declared.values(), ...granted.values()].flat().filter(folder => folder.path === path).flatMap(folder => folder.notes ?? [])
}

/** The cleaned path when it is inside one of the tab's folders; otherwise null. */
export function insideTabDataFoldersBlock(tab: string, path: string): string | null {
  const clean = cleanTabVaultPathBlock(path)
  if (!clean || clean === TAB_FOLDER_GRANTS_ROOT_BLOCK || clean.startsWith(`${TAB_FOLDER_GRANTS_ROOT_BLOCK}/`)) return null
  return tabDataFoldersBlock(tab).some(folder => clean === folder || clean.startsWith(`${folder}/`)) ? clean : null
}

/** For tests: forget every declaration. */
export function resetTabDataFoldersBlock(): void {
  declared.clear()
  granted.clear()
}
