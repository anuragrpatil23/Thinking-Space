import * as fsPromises from 'node:fs/promises';

/**
 * Delete one file or folder (vault:delete; the caller has checked it is inside the vault).
 *
 * Without `recursive`, a folder goes only when nothing at all is in it, hidden files included:
 * anything else is refused and left as it was, so a caller that means "tidy away an empty folder"
 * can never take someone's files with it.
 */
export async function deletePathBlock(full: string, recursive: boolean): Promise<void> {
  if (!recursive && (await fsPromises.lstat(full)).isDirectory()) {
    await fsPromises.rmdir(full);
    return;
  }
  await fsPromises.rm(full, { recursive, force: false });
}
