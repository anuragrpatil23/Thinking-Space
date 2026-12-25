import { isExternalDocumentPathBlock } from '@/services/lego_blocks/units/externalDocumentPathBlock'
import { isSameOrChildPathBlock, normalizeVaultRelPathBlock } from '@/services/lego_blocks/units/vaultRelPathBlock'
import { isCertainlyMissingBlock } from '@/services/lego_blocks/integrations/readIfThereBlock'
import { resolveFolderMapAgainstFilesBlock, type FolderMapOfFiles } from '@/services/lego_blocks/units/folderMapBlock'
import { CapacitorVaultFS, normalizeCapacitorStoredVaultRoot } from '@/services/lego_blocks/integrations/capacitorVaultFsBlock'
import { getVaultFS, type VaultEntry } from '@/services/lego_blocks/integrations/fsBlock'
import { getAllFilePaths, getVaultFileIndexPaths, getVaultFileIndexRecords, type VaultFileRecord } from '@/services/lego_blocks/integrations/dbBlock'
import { moveWithLinksOrch } from './movedPathReferencesOrch'
import { getStoredVaultRoot } from '../lego_blocks/units/storageKeyBlock'
import { deleteOpenFilesBlock, saveOpenFilesBlock } from '../lego_blocks/units/openFilesBlock'
import { vaultPlaceBlock } from '../lego_blocks/units/vaultPlaceBlock'
import { tellFailureBlock } from '@/services/lego_blocks/units/debugLogBlock'
import { isCapacitorNative, isElectron } from '../lego_blocks/integrations/fsBlock'

export interface FolderEntries {
  folders: string[]
  /**
   * File basenames in display order. When a `_map.md` is present, files are ordered
   * by the map (mapped entries first, unmapped alphabetical after — per the "folder
   * is truth" safety rule). Without a map, alphabetical.
   */
  files: string[]
  /**
   * Present when the folder contains a `_map.md` — parsed sections + unmapped files,
   * with map keys resolved to actual folder filenames (with extensions). Consumers
   * that don't care about the map can ignore this and just render `files`.
   */
  map?: FolderMapOfFiles
}

const FOLDER_MAP_FILENAME = '_map.md'

export type VaultPathKind = 'file' | 'folder' | 'missing'

const DRAWING_TEMPLATE = `---

excalidraw-plugin: parsed
tags: [excalidraw]

---
==⚠  Switch to EXCALIDRAW VIEW in the MORE OPTIONS menu of this document. ⚠==

# Excalidraw Data

## Text Elements

%%
## Drawing
\`\`\`json
{
  "type": "excalidraw",
  "version": 2,
  "source": "https://github.com/anthropics/thinking-space",
  "elements": [],
  "appState": {},
  "files": {}
}
\`\`\`
%%
`

function splitParent(path: string): { parent: string; name: string } {
  const normalized = normalizeVaultRelPathBlock(path)
  const idx = normalized.lastIndexOf('/')
  if (idx < 0) return { parent: '', name: normalized }
  return {
    parent: normalized.slice(0, idx),
    name: normalized.slice(idx + 1),
  }
}

function joinRel(parent: string, child: string): string {
  const base = normalizeVaultRelPathBlock(parent)
  return base ? `${base}/${child}` : child
}

function splitExtension(name: string): { stem: string; ext: string } {
  const idx = name.lastIndexOf('.')
  if (idx <= 0) return { stem: name, ext: '' }
  return { stem: name.slice(0, idx), ext: name.slice(idx) }
}

function appendNumberSuffix(name: string, n: number): string {
  if (n <= 1) return name
  const { stem, ext } = splitExtension(name)
  return `${stem} (${n})${ext}`
}

function getElectronVaultRoot(): string {
  const root = getStoredVaultRoot()?.trim()
  if (!root) throw new Error('No folder is open')
  return root
}

function normalizeNewName(name: string): string {
  const next = name.trim()
  if (!next) throw new Error('Name cannot be empty')
  if (next === '.' || next === '..') throw new Error('Invalid name')
  if (next.includes('/') || next.includes('\\')) throw new Error('Name cannot include path separators')
  return next
}

function isAbsoluteRoot(root: string): boolean {
  return root.startsWith('/') || /^[A-Za-z]:[\\/]/.test(root) || root.startsWith('\\\\')
}

function decodeFileUriPath(raw: string): string | null {
  if (!raw.toLowerCase().startsWith('file://')) return null
  const noScheme = raw.replace(/^file:\/\//i, '')
  if (!noScheme) return null
  const decoded = decodeURIComponent(noScheme)
  // file:///Users/... -> /Users/...
  if (decoded.startsWith('/')) return decoded
  // file://C:/... -> C:/...
  if (/^[A-Za-z]:\//.test(decoded)) return decoded
  return decoded
}

function resolveAbsoluteVaultRoot(rawRoot: string | null): string | null {
  const raw = (rawRoot ?? '').trim()
  if (!raw) return null
  if (raw === 'browser-fs') return null
  if (raw.startsWith('cap-picker:')) {
    const candidate = raw.slice('cap-picker:'.length).trim()
    return isAbsoluteRoot(candidate) ? candidate : null
  }
  const fromFileUri = decodeFileUriPath(raw)
  if (fromFileUri && isAbsoluteRoot(fromFileUri)) return fromFileUri
  if (isAbsoluteRoot(raw)) return raw
  return null
}

/** Rename, move, delete and copy run in the desktop app. Elsewhere they went to the Python backend, removed 2026-12-18. */
/** Whether a file here can be renamed, moved and duplicated. Where it cannot (the web app), nothing offers it: each would only throw. */
export function canChangeVaultPathsOrch(): boolean {
  return isElectron() || Boolean(getVaultFS().rename)
}

/** Whether it can be deleted: on the iPhone and iPad only where the system has a Trash to put it in. */
export function canDeleteVaultPathsOrch(): boolean {
  return isElectron() || Boolean(getVaultFS().trash)
}

/** Whether Obsidian has this folder as a vault: it then keeps its settings in it. Not known is no. */
export function isObsidianVaultOrch(): Promise<boolean> {
  return getVaultFS().exists('.obsidian').catch(() => false)
}

/** Two names a Mac's disk takes for one have the same here. */
const asOneName = (name: string) => name.normalize('NFC').toLowerCase()

/** Nothing else has this name, not even with other capitals: the Mac the vault also lives on takes the two for one. */
async function refuseTakenName(targetPath: string, sourcePath: string | null): Promise<void> {
  const { parent, name } = splitParent(targetPath)
  const { files, folders } = await getVaultFS().list(parent)
  const taken = [...files, ...folders].find(one => asOneName(one) === asOneName(name) && joinRel(parent, one) !== sourcePath)
  if (taken) throw new Error(`A file or folder already exists at "${joinRel(parent, taken)}"`)
}

const tellLinksFailed = (from: string, to: string) => (error: unknown) => {
  tellFailureBlock(`${from} is now ${to}, but the notes that link to it could not all be changed.`, error, 'Files')
}

function desktopOnlyBlock(action: string): never {
  throw new Error(`${action} works in the desktop app.`)
}

async function nextAvailableSiblingName(parentPath: string, preferredName: string): Promise<string> {
  const fs = getVaultFS()
  let folders: string[] = []
  let files: string[] = []
  try {
    const listed = await fs.list(parentPath)
    folders = listed.folders
    files = listed.files
  } catch {
    // If parent listing fails, fallback to preferred name and let filesystem call surface any errors.
    return preferredName
  }

  const taken = new Set([...folders, ...files].map(name => name.toLowerCase()))
  let n = 1
  while (true) {
    const candidate = appendNumberSuffix(preferredName, n)
    if (!taken.has(candidate.toLowerCase())) return candidate
    n += 1
  }
}

export async function getFileContent(path: string): Promise<{ content: string; size_bytes: number }> {
  const fs = getVaultFS()
  const content = await fs.read(path)
  return { content, size_bytes: new Blob([content]).size }
}

export async function listFiles(limit?: number): Promise<string[]> {
  const fs = getVaultFS()
  const files = (await fs.walkVault(['.md']))
    .map(e => e.path)
    .filter(p => !p.includes('.excalidraw'))
    .sort()

  if (typeof limit === 'number' && Number.isFinite(limit) && limit >= 0) {
    return files.slice(0, limit)
  }

  return files
}

export async function listFolders(limit = 1000): Promise<string[]> {
  // Walk vault and collect unique directory paths
  const fs = getVaultFS()
  const entries = await fs.walkVault(['.md'])
  const folderSet = new Set<string>()
  for (const entry of entries) {
    const parts = entry.path.split('/')
    // Add all parent directories
    for (let i = 1; i < parts.length; i++) {
      folderSet.add(parts.slice(0, i).join('/'))
    }
  }
  return [...folderSet].sort().slice(0, limit)
}

export async function listPdfFiles(limit = 500): Promise<string[]> {
  const fs = getVaultFS()
  const entries = await fs.walkVault(['.pdf'])
  return entries
    .map(e => e.path)
    .sort()
    .slice(0, limit)
}

/** Whether the path is only a link to a file or folder elsewhere. False where the platform does not tell. */
export async function isLinkPathOrch(path: string): Promise<boolean> {
  return getVaultFS().stat(path).then(stat => stat.isLink === true, () => false)
}

/** What is in a folder; nothing when it is not there. Throws when it is there and cannot be read: that is not an empty folder. */
export async function listFolderEntries(path: string): Promise<FolderEntries> {
  const fs = getVaultFS()
  try {
    const { folders, files } = await fs.list(path)
    const visibleFolders = folders.filter(name => !name.startsWith('.')).sort()
    const visibleFiles = files.filter(name => !name.startsWith('.')).sort()

    // No map → alphabetical, exactly like before. (Rule 2: degrade gracefully.)
    if (!visibleFiles.includes(FOLDER_MAP_FILENAME)) {
      // The phone lists a folder it could not reach as empty; asked outright, it throws then.
      if (folders.length + files.length === 0) await fs.isMissing?.(path)
      return { folders: visibleFolders, files: visibleFiles }
    }

    let mapSource = ''
    try {
      mapSource = await fs.read(path ? `${path}/${FOLDER_MAP_FILENAME}` : FOLDER_MAP_FILENAME)
    } catch {
      // Read failure → as if no map: every file still appears, alphabetical (rule 1).
      return { folders: visibleFolders, files: visibleFiles }
    }

    const { orderedFiles, map } = resolveFolderMapAgainstFilesBlock(mapSource, visibleFiles)
    return { folders: visibleFolders, files: orderedFiles, map }
  } catch (error) {
    // The vault itself is never honestly missing.
    if (!path || !(await isCertainlyMissingBlock(fs, path))) throw error
    return { folders: [], files: [] }
  }
}

/**
 * Every note's path, served from the Dexie cache.
 * Falls back to a vault walk on cold start (before sync has populated IDB).
 * Prefer this in callers that only need paths — it skips the iCloud FS walk
 * on iPhone/iPad once the first sync has completed.
 */
export async function listMarkdownPaths(): Promise<string[]> {
  const indexed = await getVaultFileIndexPaths()
  return indexed.length > 0 ? indexed : (await getVaultFS().walkVault(['.md'])).map(entry => entry.path)
}

/**
 * Complete markdown file list (path + mtime) from the Dexie `files` index —
 * unlike the `nodes` table this includes files without YAML frontmatter, so
 * search surfaces (command palette) see the whole vault. Falls back to the
 * frontmattered-nodes path set (pre-index caches) and finally a vault walk.
 */
export async function listMarkdownFileIndexEntries(): Promise<VaultFileRecord[]> {
  const indexed = await getVaultFileIndexRecords()
  if (indexed.length > 0) return indexed

  // Legacy cache populated before the files index existed — incomplete
  // (frontmattered files only) but better than an empty palette until the
  // next sync rebuilds the index.
  const cached = await getAllFilePaths()
  if (cached.size > 0) return [...cached].map(path => ({ path, mtime: 0, size: 0 }))

  const fs = getVaultFS()
  const entries = await fs.walkVault(['.md'])
  return entries.map(e => ({ path: e.path, mtime: e.mtime, size: e.size }))
}

export async function listVaultEntries(extensions: string[]): Promise<VaultEntry[]> {
  const fs = getVaultFS()
  return fs.walkVault(extensions)
}

export async function getVaultPathKind(path: string): Promise<VaultPathKind> {
  const normalized = normalizeVaultRelPathBlock(path)
  if (!normalized) return 'folder'

  const fs = getVaultFS()
  const { parent, name } = splitParent(normalized)
  try {
    const listed = await fs.list(parent)
    if (listed.folders.includes(name)) return 'folder'
    if (listed.files.includes(name)) return 'file'
    return 'missing'
  } catch {
    return 'missing'
  }
}

export async function listFolderDescendantPaths(folderPath: string): Promise<string[]> {
  const fs = getVaultFS()
  const root = normalizeVaultRelPathBlock(folderPath)
  if (!root) return []

  const output: string[] = []
  const queue: string[] = [root]
  const seen = new Set<string>()

  while (queue.length > 0) {
    const current = queue.shift()!
    if (seen.has(current)) continue
    seen.add(current)
    output.push(current)

    let listed: { folders: string[]; files: string[] }
    try {
      listed = await fs.list(current)
    } catch {
      // If listing fails this path is likely not a folder; keep it as-is.
      continue
    }

    for (const folderName of listed.folders) {
      queue.push(joinRel(current, folderName))
    }
    for (const fileName of listed.files) {
      output.push(joinRel(current, fileName))
    }
  }

  return output
}

export function getAbsolutePathForClipboardOrch(path: string): string | null {
  if (isExternalDocumentPathBlock(path)) return path
  const root = resolveAbsoluteVaultRoot(vaultPlaceBlock())
  if (!root) return null
  const normalizedRoot = root.replace(/[\\/]+$/g, '')
  const normalizedRel = normalizeVaultRelPathBlock(path)
  if (!normalizedRel) return normalizedRoot
  const separator = normalizedRoot.includes('\\') && !normalizedRoot.includes('/') ? '\\' : '/'
  const relWithSeparator = normalizedRel.replace(/[\\/]+/g, separator)
  return `${normalizedRoot}${separator}${relWithSeparator}`
}

export async function createFolderOrch(parentPath: string, preferredName = 'New Folder'): Promise<string> {
  const fs = getVaultFS()
  const cleanParent = normalizeVaultRelPathBlock(parentPath)
  const cleanPreferred = normalizeNewName(preferredName)
  const name = await nextAvailableSiblingName(cleanParent, cleanPreferred)
  const outputPath = joinRel(cleanParent, name)
  await fs.mkdir(outputPath)
  return outputPath
}

export async function createFileOrch(
  parentPath: string,
  preferredName = 'New File.md',
  content = '',
): Promise<string> {
  const fs = getVaultFS()
  const cleanParent = normalizeVaultRelPathBlock(parentPath)
  const cleanPreferred = normalizeNewName(preferredName)
  const name = await nextAvailableSiblingName(cleanParent, cleanPreferred)
  const outputPath = joinRel(cleanParent, name)
  await fs.create(outputPath, content)
  return outputPath
}

export async function createDrawingOrch(
  parentPath: string,
  preferredName = 'New Drawing.excalidraw.md',
): Promise<string> {
  return createFileOrch(parentPath, preferredName, DRAWING_TEMPLATE)
}

export async function renameVaultPathOrch(path: string, nextName: string): Promise<string> {
  const currentPath = normalizeVaultRelPathBlock(path)
  if (!currentPath) throw new Error('Your folder itself cannot be renamed here')
  const { parent } = splitParent(currentPath)
  const targetPath = joinRel(parent, normalizeNewName(nextName))
  if (targetPath === currentPath) return currentPath

  if (asOneName(targetPath) === asOneName(currentPath)) {
    // Only its capitals change: a Mac's disk finds the file itself at the new name, so the folder's list says whether another has it
    await refuseTakenName(targetPath, currentPath)
  } else if (!(await isCertainlyMissingBlock(getVaultFS(), targetPath))) {
    throw new Error(`A file or folder already exists at "${targetPath}"`)
  }

  if (isElectron()) {
    const rename = window.electronAPI?.rename
    if (!rename) throw new Error('Rename is unavailable in this desktop build')
    const { mended } = await moveWithLinksOrch(currentPath, targetPath, () => rename(getElectronVaultRoot(), currentPath, targetPath))
    // Not waited for: it can be slow, and the row answers at once
    void mended.catch(tellLinksFailed(currentPath, targetPath))
    return targetPath
  }

  const fs = getVaultFS()
  const { rename } = fs
  if (!rename) desktopOnlyBlock('Rename')
  await refuseTakenName(targetPath, currentPath)
  const { mended } = await moveWithLinksOrch(currentPath, targetPath, () => rename.call(fs, currentPath, targetPath))
  void mended.catch(tellLinksFailed(currentPath, targetPath))
  return targetPath
}

/** `nextName`: another name on the way. */
export async function moveVaultPathOrch(sourcePath: string, targetFolderPath: string, nextName?: string): Promise<string> {
  const currentPath = normalizeVaultRelPathBlock(sourcePath)
  const targetFolder = normalizeVaultRelPathBlock(targetFolderPath)
  if (!currentPath) throw new Error('Your folder itself cannot be moved')

  const sourceKind = await getVaultPathKind(currentPath)
  if (sourceKind === 'missing') throw new Error(`Path does not exist: "${currentPath}"`)
  if (sourceKind === 'folder' && isSameOrChildPathBlock(targetFolder, currentPath)) {
    throw new Error('Cannot move a folder into itself or its subfolder')
  }
  if (targetFolder && await getVaultPathKind(targetFolder) !== 'folder') {
    throw new Error(`Target folder does not exist: "${targetFolder}"`)
  }

  const { name } = splitParent(currentPath)
  if (!name) throw new Error('Invalid source path')
  const targetPath = joinRel(targetFolder, nextName === undefined ? name : normalizeNewName(nextName))
  if (targetPath === currentPath) return currentPath

  if (!(await isCertainlyMissingBlock(getVaultFS(), targetPath))) {
    throw new Error(`A file or folder already exists at "${targetPath}"`)
  }

  if (isElectron()) {
    const rename = window.electronAPI?.rename
    if (!rename) throw new Error('Move is unavailable in this desktop build')
    await (await moveWithLinksOrch(currentPath, targetPath, () => rename(getElectronVaultRoot(), currentPath, targetPath))).mended
    return targetPath
  }

  const fs = getVaultFS()
  const { rename } = fs
  if (!rename) desktopOnlyBlock('Move')
  await refuseTakenName(targetPath, currentPath)
  const { mended } = await moveWithLinksOrch(currentPath, targetPath, () => rename.call(fs, currentPath, targetPath))
  // Not waited for: a note iCloud has yet to bring would hold the list, and the file is safely there.
  void mended.catch(tellLinksFailed(currentPath, targetPath))
  return targetPath
}

export async function deleteVaultPathOrch(path: string): Promise<void> {
  const targetPath = normalizeVaultRelPathBlock(path)
  if (!targetPath) throw new Error('Your folder itself cannot be deleted')

  if (isElectron()) {
    const api = window.electronAPI
    if (!api?.deletePath) throw new Error('Delete is unavailable in this desktop build')
    await deleteOpenFilesBlock(targetPath, () => api.deletePath!(getElectronVaultRoot(), targetPath, true))
    return
  }

  desktopOnlyBlock('Delete')
}

/** The iPhone and iPad: into the system's Trash. Gives the way back, or null when the system gave none. */
export async function trashVaultPathOrch(path: string): Promise<(() => Promise<void>) | null> {
  const targetPath = normalizeVaultRelPathBlock(path)
  if (!targetPath) throw new Error('Your folder itself cannot be deleted')
  const fs = getVaultFS()
  if (!fs.trash) throw new Error('This device has no Trash for this folder, so nothing was deleted.')
  const trashedAt = await deleteOpenFilesBlock(targetPath, () => fs.trash!(targetPath))
  return trashedAt && fs.untrash ? () => fs.untrash!(targetPath, trashedAt) : null
}

export async function copyVaultPathOrch(sourcePath: string, targetPath: string): Promise<void> {
  const fromPath = normalizeVaultRelPathBlock(sourcePath)
  const toPath = normalizeVaultRelPathBlock(targetPath)
  if (!fromPath || !toPath) throw new Error('Invalid copy path')

  if (isElectron()) {
    const api = window.electronAPI
    if (!api?.copyPath) throw new Error('Copy is unavailable in this desktop build')
    if (!await api.exists(getElectronVaultRoot(), fromPath)) throw new Error(`Path does not exist: "${fromPath}"`)
    await api.copyPath(getElectronVaultRoot(), fromPath, toPath)
    return
  }

  const fs = getVaultFS()
  if (!fs.copy) desktopOnlyBlock('Copy')
  await refuseTakenName(toPath, null)
  await fs.copy(fromPath, toPath)
}

export async function duplicateFileOrch(filePath: string): Promise<string> {
  const source = normalizeVaultRelPathBlock(filePath)
  const { parent, name } = splitParent(source)
  if (!name) throw new Error('Invalid file path')
  await saveOpenFilesBlock(source)
  const { stem, ext } = splitExtension(name)
  const copyBase = `${stem} copy${ext}`
  const nextName = await nextAvailableSiblingName(parent, copyBase)
  const targetPath = joinRel(parent, nextName)
  await copyVaultPathOrch(source, targetPath)
  return targetPath
}

export async function revealVaultPathOrch(path: string): Promise<void> {
  if (!isElectron()) throw new Error('Open in Finder is available only on desktop Electron')
  const api = window.electronAPI
  if (!api?.revealPath) throw new Error('Open in Finder is unavailable in this desktop build')
  await api.revealPath(getElectronVaultRoot(), normalizeVaultRelPathBlock(path))
}

export function getOpenInSystemLabelOrch(): 'Finder' | 'Files' | null {
  if (isElectron()) return 'Finder'
  if (isCapacitorNative()) return 'Files'
  return null
}

async function openVaultPathInFilesOrch(path: string): Promise<void> {
  const normalizedPath = normalizeVaultRelPathBlock(path)
  if (!normalizedPath) throw new Error('Invalid path')

  const { vaultRoot } = normalizeCapacitorStoredVaultRoot(getStoredVaultRoot())
  // Not an address of the app's own: that one would come up in the app's place, with no way back to it.
  window.location.assign(await new CapacitorVaultFS(vaultRoot).addressInFiles(normalizedPath))
}

export async function openVaultPathInSystemOrch(path: string): Promise<'finder' | 'files'> {
  if (isElectron()) {
    await revealVaultPathOrch(path)
    return 'finder'
  }
  if (isCapacitorNative()) {
    await openVaultPathInFilesOrch(path)
    return 'files'
  }
  throw new Error('Open in system file manager is available only on Electron and Capacitor')
}

export async function openVaultPathWithDefaultAppOrch(path: string): Promise<'app' | 'files'> {
  const normalizedPath = normalizeVaultRelPathBlock(path)
  if (!normalizedPath) throw new Error('Invalid path')

  if (isElectron()) {
    const api = window.electronAPI
    if (!api?.openPath) throw new Error('Open with default app is unavailable in this desktop build')
    await api.openPath(getElectronVaultRoot(), normalizedPath)
    return 'app'
  }
  if (isCapacitorNative()) {
    await openVaultPathInFilesOrch(normalizedPath)
    return 'files'
  }
  throw new Error('Open with default app is available only on Electron and Capacitor')
}

export async function openExternalUrlOrch(url: string): Promise<void> {
  const normalized = url.trim()
  if (!/^https?:\/\//i.test(normalized)) {
    throw new Error('Only http/https URLs are supported.')
  }

  if (isElectron()) {
    const api = window.electronAPI
    if (api?.openExternal) {
      await api.openExternal(normalized)
      return
    }
  }

  window.open(normalized, '_blank', 'noopener,noreferrer')
}

export function buildThinkingSpaceFileUrlOrch(path: string): string {
  const normalizedPath = normalizeVaultRelPathBlock(path)
  const encodedPath = encodeURIComponent(normalizedPath)
  const route = `/thinking-space?file=${encodedPath}`
  if (window.location.hash.startsWith('#/')) {
    const base = window.location.href.split('#')[0]
    return `${base}#${route}`
  }
  const basePath = '/thinking-space'
  return `${window.location.origin}${basePath}?file=${encodedPath}`
}

export function openFileInNewTabOrch(path: string): void {
  const normalizedPath = normalizeVaultRelPathBlock(path)
  const route = `/thinking-space?file=${encodeURIComponent(normalizedPath)}`
  window.dispatchEvent(new CustomEvent<string>('ltm:workspace-open-route-in-new-tab', { detail: route }))
}

export function openFileInNewWindowOrch(path: string): void {
  const normalizedPath = normalizeVaultRelPathBlock(path)
  const route = `/thinking-space?file=${encodeURIComponent(normalizedPath)}`

  if (isElectron()) {
    const api = window.electronAPI
    if (!api?.newWindow) throw new Error('Open in New Window is unavailable in this desktop build')
    void api.newWindow(route)
    return
  }

  const url = buildThinkingSpaceFileUrlOrch(path)
  window.open(url, '_blank', 'noopener,noreferrer,popup=yes,width=1280,height=900')
}
