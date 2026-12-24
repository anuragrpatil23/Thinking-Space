// The vault on the iPhone and iPad, in two modes:
//   1. Relative mode: vaultRoot is a name (e.g. "LTM-Vault") in the app's own Documents
//   2. Absolute mode: vaultRoot starts with "/", and is the folder the shell knows from its picker
// The absolute mode is used when the user picks a folder via UIDocumentPickerViewController
// (including iCloud Drive folders).

import type { ListedFiles, VaultEntry, VaultFS, VaultStat, VaultFileStatBlock } from '@/services/lego_blocks/integrations/fsBlock'
import { remoteLinkedCodeTargetBlock, remoteLinkedCodeReadBlock, remoteLinkedCodeReadBytesBlock, remoteLinkedCodeStatBlock } from '@/services/lego_blocks/integrations/linkedCodeOnGithubBlock'
import {
  askVaultNativeBlock,
  changeVaultFileNativeBlock,
  inOrderBlock,
  readVaultBytesNativeBlock,
  readVaultFileNativeBlock,
  vaultLeftoversNativeBlock,
  walkVaultNativeBlock,
  writeVaultFileNativeBlock,
  type VaultLeftoverBlock,
  type VaultNativeEntryBlock,
} from '@/services/lego_blocks/integrations/vaultWalkPluginBlock'
import { base64ToBytesBlock, bytesToBase64Block } from '@/services/lego_blocks/units/byteEncodingBlock'
import { isLinkedDocumentPathBlock } from '@/services/lego_blocks/units/linkedDocumentPathBlock'
import type { VaultWriteBaseBlock } from '@/services/lego_blocks/units/vaultFileChangedBlock'
import { assertValidVaultPathBlock, vaultPathOrNullBlock } from '@/services/lego_blocks/units/vaultPathCheckBlock'

/** What the shell says in `code` when it refuses. */
const saysCode = (error: unknown, code: string) => (error as { code?: string } | null)?.code === code

export class CapacitorVaultFS implements VaultFS {
  private vaultRoot: string
  /** Only where the system has a Trash: iCloud Drive. The app's own folder on the device has none (tried on iOS 27), and nothing here erases instead. */
  readonly trash?: (path: string) => Promise<string | null>
  readonly untrash?: (path: string, trashedAt: string) => Promise<void>

  constructor(vaultRoot: string) {
    this.vaultRoot = vaultRoot
    if (!vaultRoot.includes('/Mobile Documents/')) return
    this.trash = async given => {
      const path = assertValidVaultPathBlock('trash', given)
      return (await this.inOrder(path, () => changeVaultFileNativeBlock('trash', { root: vaultRoot, path }))).trashedAt
    }
    this.untrash = (path, trashedAt) => changeVaultFileNativeBlock('untrash', { root: vaultRoot, path: assertValidVaultPathBlock('untrash', path), trashedAt })
  }

  async read(path: string): Promise<string> {
    const linked = remoteLinkedCodeTargetBlock(path)
    if (linked) return remoteLinkedCodeReadBlock(linked)
    const safePath = assertValidVaultPathBlock('read', path)
    return readVaultFileNativeBlock(this.vaultRoot, safePath)
  }

  async readAside(path: string): Promise<string> {
    return readVaultFileNativeBlock(this.vaultRoot, assertValidVaultPathBlock('read', path), true)
  }

  /** In one step, over what `expected` says, and after what was asked of this file before (`writeVaultFileNativeBlock`). */
  async write(path: string, data: string, over: VaultWriteBaseBlock = {}): Promise<void> {
    const safePath = assertValidVaultPathBlock('write', path)
    await this.inOrder(safePath, () => writeVaultFileNativeBlock(this.vaultRoot, safePath, data, over))
  }

  private inOrder<T>(path: string, change: () => Promise<T>): Promise<T> {
    return inOrderBlock(this.vaultRoot, path, change)
  }

  leftovers(): Promise<VaultLeftoverBlock[]> {
    return vaultLeftoversNativeBlock(this.vaultRoot)
  }

  async versions(path: string): Promise<{ text: string; device: string; at: number }[]> {
    if (isLinkedDocumentPathBlock(path)) return []
    return (await askVaultNativeBlock('versions', { root: this.vaultRoot, path: assertValidVaultPathBlock('versions', path) })).versions
  }

  async settleVersions(path: string, texts: string[]): Promise<void> {
    const safePath = assertValidVaultPathBlock('settleVersions', path)
    await this.inOrder(safePath, () => askVaultNativeBlock('settleVersions', { root: this.vaultRoot, path: safePath, texts }))
  }

  async readBytes(path: string): Promise<Uint8Array> {
    const linked = remoteLinkedCodeTargetBlock(path)
    if (linked) return remoteLinkedCodeReadBytesBlock(linked)
    return base64ToBytesBlock(await readVaultBytesNativeBlock(this.vaultRoot, assertValidVaultPathBlock('readBytes', path)))
  }

  async writeBytes(path: string, data: Uint8Array, { expected }: VaultWriteBaseBlock<Uint8Array> = {}): Promise<void> {
    const safePath = assertValidVaultPathBlock('writeBytes', path)
    await this.inOrder(safePath, () => writeVaultFileNativeBlock(this.vaultRoot, safePath, bytesToBase64Block(data), {
      bytes: true, expected: expected && bytesToBase64Block(expected),
    }))
  }

  async create(path: string, data: string): Promise<void> {
    // Not `exists`: that says no when it could not tell. Then nothing is created. The write looks again itself.
    if (!(await this.isMissing(path))) throw new Error(`File already exists: ${path}`)
    await this.write(path, data, { expected: null })
  }

  /** What the folder holds, and nothing when there is no such folder. Throws when nobody can say. */
  private async entriesOf(path: string): Promise<VaultNativeEntryBlock[]> {
    try {
      const { entries } = await askVaultNativeBlock('list', { root: this.vaultRoot, path })
      return entries.filter(({ name }) => !name.startsWith('.'))
    } catch (error) {
      if (saysCode(error, 'NOT_THERE')) return []
      throw error
    }
  }

  async list(path: string): Promise<ListedFiles> {
    const entries = await this.entriesOf(assertValidVaultPathBlock('list', path, { allowEmpty: true }))
    return {
      files: entries.filter(({ isFolder }) => !isFolder).map(({ name }) => name),
      folders: entries.filter(({ isFolder }) => isFolder).map(({ name }) => name),
    }
  }

  async listFileStats(path: string): Promise<VaultFileStatBlock[]> {
    const entries = await this.entriesOf(assertValidVaultPathBlock('listFileStats', path, { allowEmpty: true }))
    return entries.filter(({ isFolder }) => !isFolder).map(({ name, mtime, size }) => ({ name, mtimeMs: mtime * 1000, size }))
  }

  /** One native call for the whole tree. Throws when the folder cannot be reached: that is not an empty vault. */
  walkVault(extensions: string[] = ['.md']): Promise<VaultEntry[]> {
    return walkVaultNativeBlock(this.vaultRoot, extensions)
  }

  async stat(path: string): Promise<VaultStat> {
    const linked = remoteLinkedCodeTargetBlock(path)
    if (linked) return remoteLinkedCodeStatBlock(linked)
    const { size, mtime, ctime } = await askVaultNativeBlock('stat', { root: this.vaultRoot, path: assertValidVaultPathBlock('stat', path) })
    return { size, mtime, ctime }
  }

  async exists(path: string): Promise<boolean> {
    if (isLinkedDocumentPathBlock(path)) return this.stat(path).then(() => true, () => false)
    const safePath = vaultPathOrNullBlock('exists', path, { allowEmpty: true })
    if (safePath === null) return false
    if (!safePath) return true

    return this.isMissing(safePath).then(missing => !missing, () => false)
  }

  /** True only when that is certain, of the vault itself too; throws when nobody can say. What iCloud has not
   *  brought yet is there: counted as absent, a fresh device put defaults over profile.json. */
  async isMissing(path: string): Promise<boolean> {
    const inside = path.replace(/\\/g, '/').split('/').filter(Boolean).join('/')
    return !(await askVaultNativeBlock('isThere', { root: this.vaultRoot, path: inside })).isThere
  }

  /** The folders on the way too, but never the vault's own when that is gone. */
  async mkdir(path: string): Promise<void> {
    await askVaultNativeBlock('mkdir', { root: this.vaultRoot, path: assertValidVaultPathBlock('mkdir', path, { allowEmpty: true }) })
  }

  async delete(path: string): Promise<void> {
    const safePath = assertValidVaultPathBlock('delete', path)
    await this.inOrder(safePath, () => askVaultNativeBlock('remove', { root: this.vaultRoot, path: safePath }))
  }

  /** The address under which the Files app shows a file. */
  async addressInFiles(path: string): Promise<string> {
    if (!this.vaultRoot.startsWith('/')) throw new Error('These notes are kept inside the app, where Files does not show them.')
    const { url } = await askVaultNativeBlock('address', { root: this.vaultRoot, path: assertValidVaultPathBlock('addressInFiles', path) })
    return url.replace(/^file:/, 'shareddocuments:')
  }

  async rename(path: string, newPath: string): Promise<void> {
    await this.change('move', path, newPath)
  }

  async copy(path: string, newPath: string): Promise<void> {
    await this.change('copy', path, newPath)
  }

  private async change(what: 'move' | 'copy', path: string, newPath: string): Promise<void> {
    const [from, to] = [assertValidVaultPathBlock(what, path), assertValidVaultPathBlock(what, newPath)]
    await this.inOrder(from, () => changeVaultFileNativeBlock(what, { root: this.vaultRoot, path: from, newPath: to }))
  }

  async process(path: string, fn: (data: string) => string): Promise<void> {
    const content = await this.read(path)
    await this.write(path, fn(content), { expected: content })
  }
}

const DEFAULT_CAPACITOR_VAULT_ROOT = 'LTM-Vault'

export function normalizeCapacitorStoredVaultRoot(storedRoot: string | null): {
  vaultRoot: string
  normalizedStoredRoot: string | null
} {
  const stored = storedRoot ?? ''
  // cap-picker: prefix means a folder picked via native UIDocumentPickerViewController
  // The path after the prefix is an absolute POSIX path (e.g. /private/var/mobile/...)
  if (stored.startsWith('cap-picker:')) {
    return {
      vaultRoot: stored.slice('cap-picker:'.length),
      normalizedStoredRoot: null,
    }
  }
  // Relative path within Documents (e.g. "LTM-Vault")
  // Reject stale absolute paths from older versions
  if (stored.startsWith('/')) {
    return {
      vaultRoot: DEFAULT_CAPACITOR_VAULT_ROOT,
      normalizedStoredRoot: DEFAULT_CAPACITOR_VAULT_ROOT,
    }
  }
  const resolved = stored || DEFAULT_CAPACITOR_VAULT_ROOT
  return {
    vaultRoot: resolved,
    normalizedStoredRoot: null,
  }
}
