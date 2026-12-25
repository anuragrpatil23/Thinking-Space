// How any code reaches a vault file: one interface, and the choice of who answers it.
// API aligned with Obsidian's Vault / DataAdapter where possible. Each platform has its
// own file: electronVaultFsBlock, capacitorVaultFsBlock, browserVaultFsBlock.

import type { VaultWriteBaseBlock } from '@/services/lego_blocks/units/vaultFileChangedBlock'
import { Capacitor } from '@capacitor/core'
import { openedBrowserVaultFSBlock } from '@/services/lego_blocks/integrations/browserVaultFsBlock'
import { CapacitorVaultFS, normalizeCapacitorStoredVaultRoot } from '@/services/lego_blocks/integrations/capacitorVaultFsBlock'
import { ElectronVaultFS } from '@/services/lego_blocks/integrations/electronVaultFsBlock'
import { getStoredVaultRoot, setStoredVaultRoot } from '@/services/lego_blocks/units/storageKeyBlock'

// ── Types ──

export interface ListedFiles {
  files: string[]    // filenames (not full paths)
  folders: string[]  // folder names (not full paths)
}

export interface VaultEntry {
  path: string       // relative to vault root
  size: number
  mtime: number      // unix timestamp (seconds)
  ctime: number      // unix timestamp (seconds), creation time
}

export interface VaultStat {
  size: number
  mtime: number
  ctime?: number
  isDirectory?: boolean
  /** The path itself is a link; the rest is said of what it points at. Absent where the platform does not tell. */
  isLink?: boolean
}

// ── Interface ──

/** A file in a folder with its modification time, for caches that re-read only what changed. */
export interface VaultFileStatBlock {
  name: string
  mtimeMs: number
  size: number
}

export interface VaultFS {
  /** Files in a folder with their modification times; absent where the backend cannot list them cheaply. */
  listFileStats?(path: string): Promise<VaultFileStatBlock[]>
  read(path: string): Promise<string>
  /** `read` for a sync, where waiting for one file must not hold up the other calls; absent where `read` never does. */
  readAside?(path: string): Promise<string>
  /** With `expected`, only over exactly that: throws `VaultFileChangedError` otherwise, and the file is untouched. */
  write(path: string, data: string, over?: VaultWriteBaseBlock): Promise<void>
  readBytes(path: string): Promise<Uint8Array>
  writeBytes(path: string, data: Uint8Array, over?: VaultWriteBaseBlock<Uint8Array>): Promise<void>
  create(path: string, data: string): Promise<void>
  list(path: string): Promise<ListedFiles>
  walkVault(extensions?: string[]): Promise<VaultEntry[]>
  walkFolder?(folder: string, extensions?: string[]): Promise<VaultEntry[]> // one folder, as a whole walk lists it (walkVaultFoldersBlock)
  stat(path: string): Promise<VaultStat>
  exists(path: string): Promise<boolean>
  /** Where `exists` cannot tell "no" from "no answer" (the phone): true only when certain, throws when it is not. */
  isMissing?(path: string): Promise<boolean>
  mkdir(path: string): Promise<void>
  delete(path: string): Promise<void>
  /** The iPhone and iPad, through the shell's own file calls; the desktop has its own. Never over a file that is there. */
  rename?(path: string, newPath: string): Promise<void>
  copy?(path: string, newPath: string): Promise<void>
  /** Absent where the system has no Trash. Gives what `untrash` needs to put it back, or null when it cannot be. */
  trash?(path: string): Promise<string | null>
  untrash?(path: string, trashedAt: string): Promise<void>
  /** The phone: texts that a write which was ended left beside a name with nothing under it. */
  leftovers?(): Promise<{ temp: string; target: string; at: number }[]>
  /** The phone: what iCloud kept beside a file that two devices changed while apart, and saying that those with these
   *  very texts are safely elsewhere (`joinVersionsOrch`). `at` in ms; `device` is '' when nobody knows. */
  versions?(path: string): Promise<{ text: string; device: string; at: number }[]>
  settleVersions?(path: string, texts: string[]): Promise<void>
  process(path: string, fn: (data: string) => string): Promise<void>
}

/** The web app before a folder is picked: it has no other way to reach the vault (the Python
 *  backend it once read through was removed, 2026-12-18), so everything but `exists` refuses. */
class NoVaultFolderFS implements VaultFS {
  private refuse(): Promise<never> {
    return Promise.reject(new Error('Pick your Thinking Space folder first.'))
  }
  read(): Promise<string> { return this.refuse() }
  write(): Promise<void> { return this.refuse() }
  readBytes(): Promise<Uint8Array> { return this.refuse() }
  writeBytes(): Promise<void> { return this.refuse() }
  create(): Promise<void> { return this.refuse() }
  list(): Promise<ListedFiles> { return this.refuse() }
  walkVault(): Promise<VaultEntry[]> { return this.refuse() }
  stat(): Promise<VaultStat> { return this.refuse() }
  async exists(): Promise<boolean> { return false }
  mkdir(): Promise<void> { return this.refuse() }
  delete(): Promise<void> { return this.refuse() }
  process(): Promise<void> { return this.refuse() }
}

// ── Platform detection + singleton ──

let _instance: VaultFS | null = null

export function getVaultFS(): VaultFS {
  if (_instance) return _instance
  _instance = createVaultFS()
  return _instance
}

function createVaultFS(): VaultFS {
  // Electron desktop
  if (isElectron()) {
    const vaultRoot = getStoredVaultRoot() ?? ''
    return new ElectronVaultFS(vaultRoot)
  }
  // Capacitor mobile
  if (isCapacitorNative()) {
    const { vaultRoot, normalizedStoredRoot } = normalizeCapacitorStoredVaultRoot(getStoredVaultRoot())
    if (normalizedStoredRoot) {
      setStoredVaultRoot(normalizedStoredRoot)
    }
    return new CapacitorVaultFS(vaultRoot)
  }
  // Web: the folder that was opened, or none yet
  return openedBrowserVaultFSBlock() ?? new NoVaultFolderFS()
}

export function isElectron(): boolean {
  if (typeof window === 'undefined') return false
  return !!window.electronAPI?.isElectron
}

/** The app on a phone or a tablet. Not the desktop app: its preload names itself to Capacitor as the platform
 *  "electron", and Capacitor's own `isNativePlatform()` is true there too. */
export function isCapacitorNative(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() !== 'electron'
  } catch {
    return false
  }
}

export function getPlatformName(): 'electron' | 'ios' | 'android' | 'web' {
  if (isElectron()) return 'electron'
  if (isCapacitorNative()) {
    try {
      const platform = Capacitor.getPlatform()
      if (platform === 'ios') return 'ios'
      if (platform === 'android') return 'android'
    } catch { /* fallthrough */ }
  }
  return 'web'
}

export function setVaultFSInstance(fs: VaultFS): void {
  _instance = fs
}

/**
 * The current instance without constructing one.
 *
 * `getVaultFS()` lazily creates a platform instance, which is wrong for a
 * caller that only wants to save and restore what was already installed.
 */
export function peekVaultFSInstance(): VaultFS | null {
  return _instance
}

/** Drop the instance so the next `getVaultFS()` rebuilds it for the platform. */
export function resetVaultFSInstance(): void {
  _instance = null
}

export function setVaultRoot(path: string): void {
  setStoredVaultRoot(path)
  // Reset singleton so next getVaultFS() uses new root
  _instance = null
}

export async function selectAndSetVaultRoot(): Promise<string | null> {
  if (!isElectron()) return null
  const selected = await window.electronAPI!.selectVaultFolder()
  if (selected) {
    // Kept by main first: the next look asks main where the vault is, and must not get the old place.
    await window.electronAPI!.vaultRootSetPersisted?.(selected)
    setVaultRoot(selected)
  }
  return selected
}
