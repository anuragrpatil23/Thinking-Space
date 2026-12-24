import { getVaultFS, type VaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { readIfThereBlock } from '@/services/lego_blocks/integrations/readIfThereBlock'
import { keepUnknownBlock } from '@/services/lego_blocks/units/keepUnknownBlock'

/**
 * Write a JSON file whole again, with everything in it that `read` (the app's own reader) does not
 * understand still there. `lift` puts an earlier form of the file into the form of today. Throws, and writes nothing, when the file cannot be read or made out.
 */
export async function writeKeepingUnknownBlock<T>(fs: VaultFS, path: string, read: (raw: unknown) => T, next: T, lift: (raw: unknown) => unknown = raw => raw): Promise<void> {
  const text = await readIfThereBlock(fs, path)
  const raw = text?.trim() ? lift(JSON.parse(text)) : null
  await fs.write(path, `${JSON.stringify(raw === null ? next : keepUnknownBlock(raw, read(raw), next), null, 2)}\n`)
}

/**
 * One JSON file of choices, read and saved by that rule. `load` gives null when there is no such file yet, and
 * throws when it is there and cannot be read. `save` makes the folder it stands in.
 */
export function keptFileBlock<T>(path: string, read: (raw: unknown) => T): { load: () => Promise<T | null>; save: (next: T) => Promise<void> } {
  return {
    async load() {
      const text = await readIfThereBlock(getVaultFS(), path)
      if (text === null) return null
      return read(text.trim() ? JSON.parse(text) : null)
    },
    async save(next) {
      const fs = getVaultFS()
      const folders = path.split('/').slice(0, -1)
      for (let depth = 1; depth <= folders.length; depth += 1) await fs.mkdir(folders.slice(0, depth).join('/')).catch(() => {}) // there already
      await writeKeepingUnknownBlock(fs, path, read, next)
    },
  }
}
