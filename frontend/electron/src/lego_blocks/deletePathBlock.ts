import * as fsPromises from 'node:fs/promises';
import { shell } from 'electron';

/**
 * Delete one file or folder (vault:delete; the caller has checked it is inside the vault).
 *
 * With `recursive` it is the person's own Delete in the file list, a whole folder too, and goes to
 * the system's Trash, where it can be put back. Where there is none (some network disks) it is
 * refused and stays: nothing of theirs is erased outright (DURABILITY.md).
 *
 * Without it, the app tidies up after itself: a file goes for good, and a folder goes only when nothing at all is in it, hidden files included:
 * anything else is refused and left as it was, so a caller that means "tidy away an empty folder"
 * can never take someone's files with it. Finder's .DS_Store alone does not count as something.
 */
export async function deletePathBlock(full: string, recursive: boolean): Promise<void> {
  if (!recursive && (await fsPromises.lstat(full)).isDirectory()) {
    try {
      await fsPromises.rmdir(full);
    } catch (error) {
      // Finder leaves a .DS_Store in a folder it has shown: that is its own note, not anyone's file.
      // A folder holding nothing else is still empty. Anything more and it is refused as before.
      if ((error as NodeJS.ErrnoException).code !== 'ENOTEMPTY') throw error;
      const names = await fsPromises.readdir(full);
      if (names.length === 0 || names.some(name => name !== '.DS_Store')) throw error;
      await fsPromises.rm(`${full}/.DS_Store`, { force: false });
      await fsPromises.rmdir(full);
    }
    return;
  }
  if (!recursive) return fsPromises.rm(full, { force: false });
  await fsPromises.lstat(full); // says so itself when there is nothing there
  try {
    await shell.trashItem(full);
  } catch {
    throw new Error('It could not be moved to the Trash, so it was left where it is.');
  }
}
