import type { VaultFS } from '@/services/lego_blocks/integrations/fsBlock'

/** What Node says through the desktop's bridge, which passes only the words on, and what a browser says. */
function saysNoSuchFileBlock(error: unknown): boolean {
  if (!(error instanceof Error)) return false
  return error.name === 'NotFoundError' || /no such file/i.test(error.message)
}

/** iCloud on an older Mac keeps `.NAME.icloud` in the place of a file it has not brought down. `isMissing` looks for it itself. */
function hasStandInBlock(fs: VaultFS, path: string): Promise<boolean> {
  const at = path.lastIndexOf('/') + 1
  return fs.exists(`${path.slice(0, at)}.${path.slice(at)}.icloud`)
}

/**
 * With the whole folder gone (a disk taken out, a share dropped) every file in it is "not there", and
 * comes back with the disk. Throws then. The phone's `isMissing` asks the folders itself.
 */
async function vaultIsThereBlock(fs: VaultFS): Promise<true> {
  await fs.list('')
  return true
}

/**
 * The file's text, or null only when there certainly is no such file. For code
 * that is about to write the whole file again: a read that failed is not an
 * empty file, and `exists` also answers no when it could not tell. Taken for
 * "not there", both put a new file over everything the old one held.
 * Throws when the file is there and cannot be read, when nobody can say, and when the vault itself is gone.
 */
export async function readIfThereBlock(fs: VaultFS, path: string): Promise<string | null> {
  try {
    return await fs.read(path)
  } catch (error) {
    // The phone's words are the system's own sentence, so there the folders are asked.
    const missing = fs.isMissing ? await fs.isMissing(path) : saysNoSuchFileBlock(error) && !(await fs.exists(path)) && await vaultIsThereBlock(fs)
    if (!missing) throw error
    if (!fs.isMissing && await hasStandInBlock(fs, path)) throw new Error('it is in iCloud and not on this computer yet')
    return null
  }
}

/** The same certainty without opening the file, for what is asked for often. False when it is there, and when nobody can say. */
export async function isCertainlyMissingBlock(fs: VaultFS, path: string): Promise<boolean> {
  try {
    if (fs.isMissing) return await fs.isMissing(path)
    await fs.stat(path)
    return false
  } catch (error) {
    return !fs.isMissing && saysNoSuchFileBlock(error) && !(await hasStandInBlock(fs, path))
      && await vaultIsThereBlock(fs).catch(() => false)
  }
}
