// The vault in the desktop app: every call goes through `window.electronAPI` to main.

import type { ListedFiles, VaultEntry, VaultFS, VaultStat, VaultFileStatBlock } from '@/services/lego_blocks/integrations/fsBlock'
import { isGithubLinkedTargetBlock, remoteLinkedCodeReadBlock, remoteLinkedCodeReadBytesBlock, remoteLinkedCodeStatBlock } from '@/services/lego_blocks/integrations/linkedCodeOnGithubBlock'
import { isCertainlyMissingBlock } from '@/services/lego_blocks/integrations/readIfThereBlock'
import { base64ToBytesBlock, bytesToBase64Block, utf8ToBytesBlock, bytesToUtf8Block } from '@/services/lego_blocks/units/byteEncodingBlock'
import type { ElectronAPI } from '@/services/lego_blocks/units/electronApiBlock'
import { isExternalDocumentPathBlock } from '@/services/lego_blocks/units/externalDocumentPathBlock'
import { isLinkedDocumentPathBlock, parseLinkedDocumentPathBlock, plainLinkedErrorBlock, type LinkedDocumentKindBlock } from '@/services/lego_blocks/units/linkedDocumentPathBlock'
import { whileWritingBlock } from '@/services/lego_blocks/units/appAtWorkBlock'
import { recordSelfWriteBlock } from '@/services/lego_blocks/units/selfWriteTrackerBlock'
import { isWindowsFolderBlock, withAppSlashesBlock } from '@/services/lego_blocks/units/windowsPathBlock'
import { VaultFileChangedError, type VaultWriteBaseBlock } from '@/services/lego_blocks/units/vaultFileChangedBlock'
import { setVaultGoneBlock, VaultGoneErrorBlock } from '@/services/lego_blocks/units/vaultGoneBlock'
import { assertValidVaultPathBlock, vaultPathOrNullBlock } from '@/services/lego_blocks/units/vaultPathCheckBlock'

/** Main refuses a write over another text than was read (atomicWriteBlock.ts, FILE_CHANGED_MARK_BLOCK). Only its words cross the bridge. */
function throwWriteRefusedBlock(error: unknown, path: string, expected: unknown): never {
  const words = error instanceof Error ? error.message : ''
  if (!words.includes('VAULT_FILE_CHANGED')) throw error
  if (expected === null) throw new Error(`File already exists: ${path}`)
  throw new VaultFileChangedError(path, words.includes('VAULT_FILE_CHANGED (gone)'))
}

export class ElectronVaultFS implements VaultFS {
  private vaultRoot: string

  constructor(vaultRoot: string) {
    this.vaultRoot = vaultRoot
  }

  private get api(): ElectronAPI {
    return window.electronAPI!
  }

  /** A linked-folder path, or null. Every write below refuses one. */
  private linkedTarget(path: string): { folderId: string; relPath: string; kind: LinkedDocumentKindBlock } | null {
    if (!isLinkedDocumentPathBlock(path)) return null
    const target = parseLinkedDocumentPathBlock(path)
    if (!target) throw new Error('That linked path is not valid.')
    return target
  }

  private refuseLinkedWrite(path: string): void {
    if (isLinkedDocumentPathBlock(path)) throw new Error('Linked folders are read-only.')
  }

  /** Main makes the folders a file needs, the vault's own too when it is gone. So it is asked for first. */
  async refuseWhenGone(): Promise<void> {
    const isThere = await this.api.exists(this.vaultRoot, '')
    setVaultGoneBlock(isThere ? null : this.vaultRoot)
    if (!isThere) throw new VaultGoneErrorBlock(this.vaultRoot)
  }

  async read(path: string): Promise<string> {
    const linked = this.linkedTarget(path)
    if (linked && isGithubLinkedTargetBlock(linked)) return remoteLinkedCodeReadBlock(linked)
    if (linked) {
      const reader = linked.kind === 'code' ? this.api.linkedFoldersCodeRead : this.api.linkedFoldersDocRead
      return reader!(linked.folderId, linked.relPath).catch((err) => { throw plainLinkedErrorBlock(err) })
    }
    if (isExternalDocumentPathBlock(path) && this.api.externalFileRead) return this.api.externalFileRead(path)
    const safePath = assertValidVaultPathBlock('read', path)
    return this.api.read(this.vaultRoot, safePath)
  }

  async write(path: string, data: string, { expected }: VaultWriteBaseBlock = {}): Promise<void> {
    this.refuseLinkedWrite(path)
    if (isExternalDocumentPathBlock(path) && this.api.externalFileWrite) {
      await this.api.externalFileWrite(path, data)
      return
    }
    const safePath = assertValidVaultPathBlock('write', path)
    await this.refuseWhenGone()
    await whileWritingBlock(() => this.api.write(this.vaultRoot, safePath, data, expected)).catch((error: unknown) => throwWriteRefusedBlock(error, path, expected))
    recordSelfWriteBlock(safePath)
  }

  async readBytes(path: string): Promise<Uint8Array> {
    const linked = this.linkedTarget(path)
    if (linked && isGithubLinkedTargetBlock(linked)) return remoteLinkedCodeReadBytesBlock(linked)
    if (linked) {
      const reader = linked.kind === 'code' ? this.api.linkedFoldersCodeReadBytes : this.api.linkedFoldersDocReadBytes
      return base64ToBytesBlock(await reader!(linked.folderId, linked.relPath).catch((err) => { throw plainLinkedErrorBlock(err) }))
    }
    const safePath = assertValidVaultPathBlock('readBytes', path)
    if (this.api.readBytesBase64) {
      const base64 = await this.api.readBytesBase64(this.vaultRoot, safePath)
      return base64ToBytesBlock(base64)
    }
    const text = await this.read(safePath)
    return utf8ToBytesBlock(text)
  }

  async writeBytes(path: string, data: Uint8Array, { expected }: VaultWriteBaseBlock<Uint8Array> = {}): Promise<void> {
    this.refuseLinkedWrite(path)
    const safePath = assertValidVaultPathBlock('writeBytes', path)
    if (this.api.writeBytesBase64) {
      await this.refuseWhenGone()
      await whileWritingBlock(() => this.api.writeBytesBase64!(this.vaultRoot, safePath, bytesToBase64Block(data), expected && bytesToBase64Block(expected)))
        .catch((error: unknown) => throwWriteRefusedBlock(error, path, expected))
      recordSelfWriteBlock(safePath)
      return
    }
    await this.write(safePath, bytesToUtf8Block(data), { expected: expected && bytesToUtf8Block(expected) })
  }

  async create(path: string, data: string): Promise<void> {
    if (!(await isCertainlyMissingBlock(this, path))) throw new Error(`File already exists: ${path}`)
    await this.write(path, data, { expected: null })
  }

  async list(path: string): Promise<ListedFiles> {
    const safePath = assertValidVaultPathBlock('list', path, { allowEmpty: true })
    return this.api.list(this.vaultRoot, safePath || '.')
  }

  async listFileStats(path: string): Promise<VaultFileStatBlock[]> {
    const safePath = assertValidVaultPathBlock('listFileStats', path, { allowEmpty: true })
    if (!this.api.listFileStats) throw new Error('listFileStats unavailable')
    return this.api.listFileStats(this.vaultRoot, safePath || '.')
  }

  async walkVault(extensions: string[] = ['.md']): Promise<VaultEntry[]> {
    return this.withAppSlashes(await this.api.walkVault(this.vaultRoot, extensions))
  }
  async walkFolder(folder: string, extensions: string[] = ['.md']): Promise<VaultEntry[]> {
    return this.withAppSlashes(await this.api.walkVault(this.vaultRoot, extensions, folder))
  }
  /** On Windows main lists `journal\note.md`. */
  private withAppSlashes(entries: VaultEntry[]): VaultEntry[] {
    return isWindowsFolderBlock(this.vaultRoot) ? entries.map(entry => ({ ...entry, path: withAppSlashesBlock(entry.path, this.vaultRoot) })) : entries
  }

  async stat(path: string): Promise<VaultStat> {
    const linked = this.linkedTarget(path)
    if (linked && isGithubLinkedTargetBlock(linked)) return remoteLinkedCodeStatBlock(linked)
    if (linked) {
      const reader = linked.kind === 'code' ? this.api.linkedFoldersCodeStat : this.api.linkedFoldersDocStat
      return reader!(linked.folderId, linked.relPath).catch((err) => { throw plainLinkedErrorBlock(err) })
    }
    if (isExternalDocumentPathBlock(path) && this.api.externalFileStat) return this.api.externalFileStat(path)
    const safePath = assertValidVaultPathBlock('stat', path)
    return this.api.stat(this.vaultRoot, safePath)
  }

  async exists(path: string): Promise<boolean> {
    if (isLinkedDocumentPathBlock(path)) return this.stat(path).then(() => true, () => false)
    if (isExternalDocumentPathBlock(path) && this.api.externalFileStat) {
      return this.api.externalFileStat(path).then(() => true, () => false)
    }
    const safePath = vaultPathOrNullBlock('exists', path)
    if (safePath === null) return false
    return this.api.exists(this.vaultRoot, safePath)
  }

  async mkdir(path: string): Promise<void> {
    this.refuseLinkedWrite(path)
    const safePath = assertValidVaultPathBlock('mkdir', path, { allowEmpty: true })
    await this.refuseWhenGone()
    return this.api.mkdir(this.vaultRoot, safePath)
  }

  async delete(path: string): Promise<void> {
    this.refuseLinkedWrite(path)
    const safePath = assertValidVaultPathBlock('delete', path)
    if (this.api.deletePath) {
      await this.api.deletePath(this.vaultRoot, safePath, false)
    }
  }

  async process(path: string, fn: (data: string) => string): Promise<void> {
    const content = await this.read(path)
    await this.write(path, fn(content), { expected: content })
  }
}
