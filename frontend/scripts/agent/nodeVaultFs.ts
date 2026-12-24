// The vault for the command line: the disk itself, through node.

import * as fsPromises from 'node:fs/promises'
import * as path from 'node:path'
import { atomicWriteForPageBlock, FILE_CHANGED_MARK_BLOCK } from '../../electron/src/lego_blocks/atomicWriteBlock'
import type { ListedFiles, VaultEntry, VaultFS, VaultStat } from '../../src/services/lego_blocks/integrations/fsBlock'
import { isCertainlyMissingBlock } from '../../src/services/lego_blocks/integrations/readIfThereBlock'
import { EXCLUDED_DIRS } from '../../src/services/lego_blocks/units/vaultConstantsBlock'
import { VaultFileChangedError, type VaultWriteBaseBlock } from '../../src/services/lego_blocks/units/vaultFileChangedBlock'

/** The same refusal, in the words every backend uses (electronVaultFsBlock does this too). */
function throwWriteRefusedBlock(error: unknown, path: string, expected: unknown): never {
  const words = error instanceof Error ? error.message : ''
  if (!words.includes(FILE_CHANGED_MARK_BLOCK)) throw error
  if (expected === null) throw new Error(`File already exists: ${path}`)
  throw new VaultFileChangedError(path, words.includes(`${FILE_CHANGED_MARK_BLOCK} (gone)`))
}

export class NodeVaultFS implements VaultFS {
  private readonly vaultRoot: string

  constructor(vaultRoot: string) {
    this.vaultRoot = path.resolve(vaultRoot)
  }

  async read(relPath: string): Promise<string> {
    const full = this.assertInsideVault(relPath)
    return fsPromises.readFile(full, 'utf-8')
  }

  async write(relPath: string, data: string, { expected }: VaultWriteBaseBlock = {}): Promise<void> {
    const full = this.assertInsideVault(relPath)
    await atomicWriteForPageBlock(full, data, expected).catch((error: unknown) => throwWriteRefusedBlock(error, relPath, expected))
  }

  async create(relPath: string, data: string): Promise<void> {
    if (!(await isCertainlyMissingBlock(this, relPath))) {
      throw new Error(`File already exists: ${relPath}`)
    }
    await this.write(relPath, data, { expected: null })
  }

  async list(relPath: string): Promise<ListedFiles> {
    const full = this.assertInsideVault(relPath || '.')
    const entries = await fsPromises.readdir(full, { withFileTypes: true })
    const files: string[] = []
    const folders: string[] = []
    for (const entry of entries) {
      if (entry.name.startsWith('.') || EXCLUDED_DIRS.has(entry.name)) continue
      if (entry.isDirectory()) folders.push(entry.name)
      else files.push(entry.name)
    }
    return { files, folders }
  }

  async walkVault(extensions: string[] = ['.md']): Promise<VaultEntry[]> {
    const extSet = new Set(extensions.map(ext => ext.toLowerCase()))
    const results: VaultEntry[] = []

    const walk = async (dir: string): Promise<void> => {
      // Spelled out rather than inferred from `readdir`: its overloads resolve
      // to the Buffer-name variant, and `entry.name` then isn't a string.
      let entries: import('node:fs').Dirent[]
      try {
        entries = await fsPromises.readdir(dir, { withFileTypes: true })
      } catch {
        return
      }

      for (const entry of entries) {
        if (entry.name.startsWith('.') || EXCLUDED_DIRS.has(entry.name)) continue
        const full = path.join(dir, entry.name)
        if (entry.isDirectory()) {
          await walk(full)
          continue
        }
        if (entry.isFile()) {
          const ext = path.extname(entry.name).toLowerCase()
          if (!extSet.has(ext)) continue

          try {
            const stat = await fsPromises.stat(full)
            results.push({
              path: this.toVaultRelativePath(full),
              size: stat.size,
              mtime: stat.mtimeMs / 1000,
              ctime: stat.birthtimeMs / 1000,
            })
          } catch {
            // Skip unreadable files.
          }
        }
      }
    }

    await walk(this.vaultRoot)
    return results
  }

  async stat(relPath: string): Promise<VaultStat> {
    const full = this.assertInsideVault(relPath)
    const stat = await fsPromises.stat(full)
    return {
      size: stat.size,
      mtime: stat.mtimeMs / 1000,
      ctime: stat.birthtimeMs / 1000,
      isDirectory: stat.isDirectory(),
    }
  }

  async exists(relPath: string): Promise<boolean> {
    const full = this.assertInsideVault(relPath)
    try {
      await fsPromises.access(full)
      return true
    } catch {
      return false
    }
  }

  async mkdir(relPath: string): Promise<void> {
    const full = this.assertInsideVault(relPath)
    await fsPromises.mkdir(full, { recursive: true })
  }

  async process(relPath: string, fn: (data: string) => string): Promise<void> {
    const content = await this.read(relPath)
    await this.write(relPath, fn(content), { expected: content })
  }

  async readBytes(relPath: string): Promise<Uint8Array> {
    return new Uint8Array(await fsPromises.readFile(this.assertInsideVault(relPath)))
  }

  async writeBytes(relPath: string, data: Uint8Array, { expected }: VaultWriteBaseBlock<Uint8Array> = {}): Promise<void> {
    const full = this.assertInsideVault(relPath)
    await atomicWriteForPageBlock(full, data, expected).catch((error: unknown) => throwWriteRefusedBlock(error, relPath, expected))
  }

  async delete(relPath: string): Promise<void> {
    await fsPromises.rm(this.assertInsideVault(relPath), { recursive: true, force: true })
  }

  private assertInsideVault(relPath: string): string {
    const candidate = path.resolve(this.vaultRoot, relPath || '.')
    const relative = path.relative(this.vaultRoot, candidate)
    // The app's own test (vaultPathGuardBlock): `..notes.md` is a name inside the vault, `../notes.md` is not
    if (relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
      throw new Error(`Path traversal detected: ${relPath}`)
    }
    return candidate
  }

  private toVaultRelativePath(fullPath: string): string {
    return path.relative(this.vaultRoot, fullPath).split(path.sep).join('/')
  }
}
