import type { VaultFS } from '@/services/lego_blocks/integrations/fsBlock'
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
