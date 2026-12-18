import * as fs from 'fs';
import * as fsPromises from 'fs/promises';
import * as path from 'path';
import { EXCLUDED_DIRS } from './vaultConstantsBlock';

export interface WalkedVaultFileBlock { path: string; size: number; mtime: number; ctime: number }

/** Every file under the vault root with one of `extensions`, skipping dot folders and EXCLUDED_DIRS. The root must already be authorized.
 *  `under`: only that folder of the vault, with the same files a whole walk would list there; a folder outside the vault is refused. */
export async function walkVaultBlock(rootResolved: string, extensions: string[], under?: string): Promise<WalkedVaultFileBlock[]> {
  const extSet = new Set(extensions);
  const results: WalkedVaultFileBlock[] = [];

  async function walk(dir: string) {
    let entries: fs.Dirent[];
    try {
      entries = await fsPromises.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }

    // Collect subdirectories and files in a single pass
    const subdirPromises: Promise<void>[] = [];
    const fileStatPromises: Promise<void>[] = [];

    for (const entry of entries) {
      if (entry.name.startsWith('.') || EXCLUDED_DIRS.has(entry.name)) continue;
      const full = path.join(dir, entry.name);

      if (entry.isDirectory()) {
        // Parallelize directory recursion instead of sequential await
        subdirPromises.push(walk(full));
        continue;
      }

      if (entry.isSymbolicLink()) {
        // Single stat call for symlinks — check if it's a file (not dir)
        fileStatPromises.push(
          fsPromises.stat(full).then(st => {
            if (!st.isFile()) return;
            const ext = path.extname(entry.name).toLowerCase();
            if (!extSet.has(ext)) return;
            results.push({
              path: path.relative(rootResolved, full),
              size: st.size,
              mtime: st.mtimeMs / 1000,
              ctime: st.birthtimeMs / 1000,
            });
          }).catch(() => { /* skip unreadable */ }),
        );
        continue;
      }

      if (!entry.isFile()) continue;

      const ext = path.extname(entry.name).toLowerCase();
      if (!extSet.has(ext)) continue;

      // Single stat call per matching file (was 2-3 stats before)
      fileStatPromises.push(
        fsPromises.stat(full).then(st => {
          results.push({
            path: path.relative(rootResolved, full),
            size: st.size,
            mtime: st.mtimeMs / 1000,
            ctime: st.birthtimeMs / 1000,
          });
        }).catch(() => { /* skip unreadable */ }),
      );
    }

    // Wait for all subdirs and file stats in parallel
    await Promise.all([...subdirPromises, ...fileStatPromises]);
  }

  if (under === undefined) {
    await walk(rootResolved);
    return results;
  }
  if (typeof under !== 'string') throw new Error('The folder to walk must be a vault path.');
  const start = path.resolve(rootResolved, under);
  const rel = path.relative(rootResolved, start);
  if (rel.startsWith('..') || path.isAbsolute(rel)) throw new Error('Path traversal detected');
  // A whole walk never enters these, so neither does this one
  if (rel.split(path.sep).some(part => part.startsWith('.') || EXCLUDED_DIRS.has(part))) return results;
  await walk(start);
  return results;
}
