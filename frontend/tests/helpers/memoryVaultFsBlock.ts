import type { VaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { VaultFileChangedError } from '@/services/lego_blocks/units/vaultFileChangedBlock'

/** A vault held in memory, for tests of code that reads and writes through `getVaultFS()`. */
export function createMemoryVaultFsBlock(initial: Record<string, string> = {}) {
  const files = new Map<string, string>(Object.entries(initial))
  const folders = new Set<string>()
  // Files written as bytes keep their bytes here; `files` holds '' for them so listing and existence work.
  const binary = new Map<string, Uint8Array>()
  let clock = 1000
  const mtimes = new Map<string, number>()
  for (const path of files.keys()) mtimes.set(path, clock)
  const under = (folder: string, path: string) => path.startsWith(`${folder}/`) && !path.slice(folder.length + 1).includes('/')
  const fs: VaultFS = {
    async read(path) {
      const text = files.get(path)
      if (text === undefined) throw new Error(`No such file: ${path}`)
      const bytes = binary.get(path)
      return bytes ? new TextDecoder().decode(bytes) : text
    },
    async write(path, data, { expected } = {}) {
      if (expected === null && files.has(path)) throw new Error(`File already exists: ${path}`)
      if (typeof expected === 'string' && (!files.has(path) || await fs.read(path) !== expected)) throw new VaultFileChangedError(path, !files.has(path))
      binary.delete(path)
      files.set(path, data)
      clock += 1
      mtimes.set(path, clock)
    },
    async readBytes(path) {
      const bytes = binary.get(path)
      if (bytes) return bytes.slice()
      const text = files.get(path)
      if (text === undefined) throw new Error(`No such file: ${path}`)
      return new TextEncoder().encode(text)
    },
    async writeBytes(path, data) {
      files.set(path, '')
      binary.set(path, data.slice())
      clock += 1
      mtimes.set(path, clock)
    },
    async create(path, data) { await fs.write(path, data) },
    async list(folder) {
      return {
        files: [...files.keys()].filter(path => under(folder, path)).map(path => path.slice(folder.length + 1)),
        folders: [...new Set([...files.keys(), ...[...folders].map(name => `${name}/`)]
          .filter(path => path.startsWith(`${folder}/`) && path.slice(folder.length + 1).includes('/'))
          .map(path => path.slice(folder.length + 1).split('/')[0]))],
      }
    },
    async listFileStats(folder) {
      return [...files.keys()].filter(path => under(folder, path)).map(path => ({
        name: path.slice(folder.length + 1),
        mtimeMs: mtimes.get(path) ?? 0,
        size: binary.get(path)?.length ?? files.get(path)!.length,
      }))
    },
    async walkVault() { return [] },
    async stat(path) {
      // As every real one does
      if (!await fs.exists(path)) throw new Error(`No such file: ${path}`)
      return { size: files.get(path)?.length ?? 0, mtime: mtimes.get(path) ?? 0 }
    },
    async exists(path) { return files.has(path) || folders.has(path) || [...files.keys()].some(file => file.startsWith(`${path}/`)) },
    async mkdir(path) { folders.add(path) },
    async delete(path) { files.delete(path); binary.delete(path) },
    async process(path, fn) { await fs.write(path, fn(await fs.read(path))) },
  }
  return { fs, files, binary }
}
