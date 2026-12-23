import type { VaultFS } from '@/services/lego_blocks/integrations/fsBlock'

/** What Node says through the desktop's bridge, which passes only the words on, and what a browser says. */
function saysNoSuchFileBlock(error: unknown): boolean {
  if (!(error instanceof Error)) return false
  return error.name === 'NotFoundError' || /no such file/i.test(error.message)
}

/**
 * The file's text, or null only when there certainly is no such file. For code
 * that is about to write the whole file again: a read that failed is not an
 * empty file, and `exists` also answers no when it could not tell. Taken for
 * "not there", both put a new file over everything the old one held.
 * Throws when the file is there and cannot be read, and when nobody can say.
 */
export async function readIfThereBlock(fs: VaultFS, path: string): Promise<string | null> {
  try {
    return await fs.read(path)
  } catch (error) {
    // The phone's words are the system's own sentence, so there the folders are asked.
    const missing = fs.isMissing ? await fs.isMissing(path) : saysNoSuchFileBlock(error) && !(await fs.exists(path))
    if (missing) return null
    throw error
  }
}
