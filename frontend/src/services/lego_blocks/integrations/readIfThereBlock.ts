import type { VaultFS } from '@/services/lego_blocks/integrations/fsBlock'

/**
 * The file's text, or null only when there is no such file. For code that is
 * about to write the whole file again: `exists` also answers "no" when a folder
 * could not be listed for a moment (iCloud), and a read that failed is not an
 * empty file. Both would put a new file over everything the old one held.
 * Throws when the file is there and cannot be read.
 */
export async function readIfThereBlock(fs: VaultFS, path: string): Promise<string | null> {
  try {
    return await fs.read(path)
  } catch (error) {
    if (await fs.exists(path)) throw error
    return null
  }
}
