// The vault in a browser: a folder the person opened, through the File System Access API.

import type { ListedFiles, VaultEntry, VaultFS, VaultStat } from '@/services/lego_blocks/integrations/fsBlock'
import { remoteLinkedCodeTargetBlock, remoteLinkedCodeReadBlock, remoteLinkedCodeReadBytesBlock, remoteLinkedCodeStatBlock } from '@/services/lego_blocks/integrations/linkedCodeOnGithubBlock'
import { isCertainlyMissingBlock } from '@/services/lego_blocks/integrations/readIfThereBlock'
import { fewAtOnceBlock } from '@/services/lego_blocks/units/fewAtOnceBlock'
import { isLinkedDocumentPathBlock } from '@/services/lego_blocks/units/linkedDocumentPathBlock'
import { tellOtherTabsSavedBlock } from '@/services/lego_blocks/units/savedInOtherTabBlock'
import { VaultFileChangedError, type VaultWriteBaseBlock } from '@/services/lego_blocks/units/vaultFileChangedBlock'
import { getStoredVaultRoot } from '@/services/lego_blocks/units/storageKeyBlock'
import { EXCLUDED_DIRS } from '@/services/lego_blocks/units/vaultConstantsBlock'
import { setBrowserVaultFolderNameBlock } from '@/services/lego_blocks/units/vaultNameBlock'
import { assertValidVaultPathBlock, isValidVaultPathBlock } from '@/services/lego_blocks/units/vaultPathCheckBlock'
import { getSyncExcludedPathPrefixes, isFolderSyncSkippedBlock, isPathSyncExcluded } from '@/services/lego_blocks/units/vaultSyncExclusionsBlock'

// Store the directory handle in IndexedDB for persistence across sessions.
const FS_HANDLE_DB = 'ltm-fs-handles'
const FS_HANDLE_STORE = 'handles'
const FS_HANDLE_KEY = 'vault-root'

async function persistDirectoryHandle(handle: FileSystemDirectoryHandle): Promise<void> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(FS_HANDLE_DB, 1)
    req.onupgradeneeded = () => {
      req.result.createObjectStore(FS_HANDLE_STORE)
    }
    req.onsuccess = () => {
      const tx = req.result.transaction(FS_HANDLE_STORE, 'readwrite')
      tx.objectStore(FS_HANDLE_STORE).put(handle, FS_HANDLE_KEY)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    }
    req.onerror = () => reject(req.error)
  })
}

export async function getPersistedDirectoryHandle(): Promise<FileSystemDirectoryHandle | null> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(FS_HANDLE_DB, 1)
    req.onupgradeneeded = () => {
      req.result.createObjectStore(FS_HANDLE_STORE)
    }
    req.onsuccess = () => {
      const tx = req.result.transaction(FS_HANDLE_STORE, 'readonly')
      const get = tx.objectStore(FS_HANDLE_STORE).get(FS_HANDLE_KEY)
      get.onsuccess = () => resolve(get.result ?? null)
      get.onerror = () => reject(get.error)
    }
    req.onerror = () => reject(req.error)
  })
}

/** What is in a folder; the DOM types here do not know it can be asked. */
const entriesOf = (dir: FileSystemDirectoryHandle) =>
  (dir as unknown as { entries(): AsyncIterable<[string, FileSystemHandle]> }).entries()

export class BrowserVaultFS implements VaultFS {
  private root: FileSystemDirectoryHandle

  constructor(root: FileSystemDirectoryHandle) {
    this.root = root
  }

  private async resolveFile(filePath: string, create = false): Promise<FileSystemFileHandle> {
    assertValidVaultPathBlock(create ? 'write' : 'read', filePath)
    const parts = filePath.split('/').filter(Boolean)
    const fileName = parts.pop()!
    let dir = this.root
    for (const segment of parts) {
      dir = await dir.getDirectoryHandle(segment, { create })
    }
    return dir.getFileHandle(fileName, { create })
  }

  private async resolveDir(dirPath: string, create = false): Promise<FileSystemDirectoryHandle> {
    assertValidVaultPathBlock(create ? 'mkdir' : 'list', dirPath, { allowEmpty: true })
    const parts = dirPath.split('/').filter(Boolean)
    let dir = this.root
    for (const segment of parts) {
      dir = await dir.getDirectoryHandle(segment, { create })
    }
    return dir
  }

  async read(filePath: string): Promise<string> {
    const linked = remoteLinkedCodeTargetBlock(filePath)
    if (linked) return remoteLinkedCodeReadBlock(linked)
    const handle = await this.resolveFile(filePath)
    const file = await handle.getFile()
    return file.text()
  }

  /** Over exactly what `expected` says, when it is given (docs/contracts/DURABILITY.md). */
  private async put<T extends string | Uint8Array<ArrayBuffer>>(filePath: string, data: T, expected: T | null | undefined, isStill: (now: File, expected: T) => Promise<boolean>): Promise<void> {
    if (expected === null && !(await isCertainlyMissingBlock(this, filePath))) throw new Error(`File already exists: ${filePath}`)
    const isOver = expected !== null && expected !== undefined
    // One that is gone is not made again for words that were to go over others.
    const handle = await this.resolveFile(filePath, !isOver).catch((error: unknown) => {
      if (isOver && (error as { name?: string } | null)?.name === 'NotFoundError') throw new VaultFileChangedError(filePath, true)
      throw error
    })
    // Nothing is in the file until it is closed, so what stands there is compared last.
    const writable = await handle.createWritable()
    await writable.write(data)
    if (isOver && !(await isStill(await handle.getFile(), expected))) {
      await writable.abort()
      throw new VaultFileChangedError(filePath)
    }
    await writable.close()
    tellOtherTabsSavedBlock(filePath)
  }

  async write(filePath: string, data: string, { expected }: VaultWriteBaseBlock = {}): Promise<void> {
    await this.put(filePath, data, expected, async (now, was) => await now.text() === was)
  }

  async readBytes(filePath: string): Promise<Uint8Array> {
    const linked = remoteLinkedCodeTargetBlock(filePath)
    if (linked) return remoteLinkedCodeReadBytesBlock(linked)
    const handle = await this.resolveFile(filePath)
    const file = await handle.getFile()
    const buffer = await file.arrayBuffer()
    return new Uint8Array(buffer)
  }

  async writeBytes(filePath: string, data: Uint8Array, { expected }: VaultWriteBaseBlock<Uint8Array> = {}): Promise<void> {
    await this.put(filePath, new Uint8Array(data), expected && new Uint8Array(expected), async (now, was) => {
      const bytes = new Uint8Array(await now.arrayBuffer())
      return bytes.length === was.length && bytes.every((byte, at) => byte === was[at])
    })
  }

  async create(filePath: string, data: string): Promise<void> {
    if (!(await isCertainlyMissingBlock(this, filePath))) throw new Error(`File already exists: ${filePath}`)
    await this.write(filePath, data)
  }

  async list(dirPath: string): Promise<ListedFiles> {
    const dir = await this.resolveDir(dirPath)
    const files: string[] = []
    const folders: string[] = []
    for await (const [name, handle] of entriesOf(dir)) {
      if (name.startsWith('.')) continue
      if (handle.kind === 'directory') folders.push(name)
      else files.push(name)
    }
    return { files, folders }
  }

  async walkVault(extensions: string[] = ['.md']): Promise<VaultEntry[]> {
    const extSet = new Set(extensions)
    const entries: VaultEntry[] = []
    const excludedPrefixes = getSyncExcludedPathPrefixes()
    const inTurn = fewAtOnceBlock(16)

    const walk = async (dir: FileSystemDirectoryHandle, prefix: string) => {
      // Collect all entries first (async iterator must be consumed sequentially)
      const items: Array<[string, FileSystemHandle]> = []
      for await (const [name, handle] of entriesOf(dir)) {
        if (name.startsWith('.') || EXCLUDED_DIRS.has(name)) continue
        const relPath = prefix ? `${prefix}/${name}` : name
        if (excludedPrefixes.length > 0 && (handle.kind === 'directory' ? isFolderSyncSkippedBlock : isPathSyncExcluded)(relPath, excludedPrefixes)) continue
        items.push([name, handle])
      }

      // Then process subdirs and file stats in parallel
      const promises: Promise<void>[] = []
      for (const [name, handle] of items) {
        const relPath = prefix ? `${prefix}/${name}` : name

        if (handle.kind === 'directory') {
          promises.push(walk(handle as FileSystemDirectoryHandle, relPath))
        } else {
          const ext = '.' + name.split('.').pop()?.toLowerCase()
          if (!extSet.has(ext || '')) continue
          promises.push(
            inTurn(() => (handle as FileSystemFileHandle).getFile()).then(file => {
              entries.push({
                path: relPath, size: file.size, mtime: file.lastModified / 1000,
                ctime: file.lastModified / 1000, // File System Access API doesn't expose ctime
              })
            }),
          )
        }
      }

      await Promise.all(promises)
    }

    await walk(this.root, '')
    return entries
  }

  async stat(filePath: string): Promise<VaultStat> {
    const linked = remoteLinkedCodeTargetBlock(filePath)
    if (linked) return remoteLinkedCodeStatBlock(linked)
    assertValidVaultPathBlock('stat', filePath)
    // Try as file first, then as directory
    try {
      const handle = await this.resolveFile(filePath)
      const file = await handle.getFile()
      return {
        size: file.size,
        mtime: file.lastModified / 1000,
        ctime: file.lastModified / 1000,
        isDirectory: false,
      }
    } catch {
      // Try as directory
      await this.resolveDir(filePath)
      return { size: 0, mtime: 0, ctime: 0, isDirectory: true }
    }
  }

  async exists(filePath: string): Promise<boolean> {
    if (isLinkedDocumentPathBlock(filePath)) return this.stat(filePath).then(() => true, () => false)
    if (!isValidVaultPathBlock(filePath, { allowEmpty: true })) return false
    try {
      await this.stat(filePath)
      return true
    } catch {
      return false
    }
  }

  async mkdir(dirPath: string): Promise<void> {
    await this.resolveDir(dirPath, true)
  }

  async delete(filePath: string): Promise<void> {
    assertValidVaultPathBlock('delete', filePath)
    const parts = filePath.split('/').filter(Boolean)
    const fileName = parts.pop()!
    let dir = this.root
    for (const segment of parts) {
      dir = await dir.getDirectoryHandle(segment)
    }
    await dir.removeEntry(fileName)
  }

  async process(filePath: string, fn: (data: string) => string): Promise<void> {
    await this.write(filePath, fn(await this.read(filePath)))
  }
}

// The folder a browser opened. Held here, apart from the
// one `getVaultFS` keeps, because that is dropped on every vault-root change, and a directory handle cannot be rebuilt
// from the stored root the way a native path can: it needs the picker or a
// permission grant.
let openedFolder: BrowserVaultFS | null = null

/** Stored vault root meaning "the folder this browser opened". */
export const BROWSER_VAULT_ROOT_BLOCK = 'browser-fs'

export function isBrowserFSAvailable(): boolean {
  return typeof window !== 'undefined' && typeof window.showDirectoryPicker === 'function'
}

/**
 * Reconnect the folder this browser opened before.
 *
 * Chrome keeps the handle but usually drops the permission between visits, and
 * only lets a page ask again from a click. So `prompt: false` (on load)
 * succeeds only while permission is still granted, and `prompt: true` is for a
 * button handler.
 */
export async function initBrowserVaultFS(options: { prompt?: boolean } = {}): Promise<BrowserVaultFS | null> {
  if (!isBrowserFSAvailable()) return null

  const handle = await getPersistedDirectoryHandle()
  if (!handle) return null

  let perm = await handle.queryPermission({ mode: 'readwrite' })
  if (perm !== 'granted' && options.prompt) {
    perm = await handle.requestPermission({ mode: 'readwrite' })
  }
  if (perm !== 'granted') return null

  openedFolder = new BrowserVaultFS(handle)
  setBrowserVaultFolderNameBlock(handle.name)
  return openedFolder
}

/** The folder this browser has open, when that is the one the app is set to. */
export function openedBrowserVaultFSBlock(): BrowserVaultFS | null {
  return getStoredVaultRoot() === BROWSER_VAULT_ROOT_BLOCK ? openedFolder : null
}

/** Whether this page has a browser-opened folder connected right now. */
export function hasBrowserVaultFSBlock(): boolean {
  return openedFolder !== null
}

export async function pickAndInitBrowserVaultFS(): Promise<BrowserVaultFS> {
  const handle = await window.showDirectoryPicker({ mode: 'readwrite' })
  await persistDirectoryHandle(handle)
  openedFolder = new BrowserVaultFS(handle)
  setBrowserVaultFolderNameBlock(handle.name)
  return openedFolder
}
