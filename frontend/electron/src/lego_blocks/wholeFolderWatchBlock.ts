/**
 * One watch over a whole folder, for Windows. There chokidar opens a watch for
 * every folder and reads every file first, on the main thread: 46 seconds of the
 * first minute with 11,000 folders, and no folder in the vault could be renamed
 * while the app was open (issues 11 and 16). Windows itself can watch a whole tree
 * with one handle on its top. It says less than chokidar, so this adds the rest:
 *
 * - It names a path and not what became of it: that is looked up once the path
 *   has been quiet, which also waits until a file is written whole.
 * - Of a folder that was moved it names only the folder. What is in a new one is
 *   listed here; that a gone path was a folder is known from the list of folders,
 *   made in the background after the watch has begun. The files that were in it are
 *   not named: the page reads the vault again for a folder that went.
 * - It does not follow a linked folder: each gets a watch of its own.
 * - When too much happens at once Windows drops events and names nothing. Then
 *   the folder itself is told as new, on which the page reads the vault again.
 */

import * as fs from 'fs';
import * as fsPromises from 'fs/promises';
import * as path from 'path';

export type WholeFolderEventKindBlock = 'add' | 'change' | 'unlink' | 'addDir' | 'unlinkDir';

interface WholeFolderWatchOptions {
  /** Of a path relative to the folder. What is under a left-out folder is never listed. */
  isLeftOut: (relativePath: string) => boolean;
  tell: (kind: WholeFolderEventKindBlock, fullPath: string) => void;
}

/** A path is looked at after it was quiet this long, and told when its size is then the same as before. */
const QUIET_MS = 150;
/** More than this waiting at once (an archive unpacked, a branch switched): one reading of the vault is cheaper. */
const MOST_WAITING = 2000;
/** A vault on a drive that went away: tried again this much later. */
const AGAIN_MS = 10_000;
const FOLDERS_AT_ONCE = 8;

interface Waiting { timer: NodeJS.Timeout; isNamed: boolean; size: number | null }

const isWithin = (child: string, folder: string): boolean => {
  const between = path.relative(folder, child);
  return between !== '..' && !between.startsWith(`..${path.sep}`) && !path.isAbsolute(between);
};

export function watchWholeFolderBlock(root: string, { isLeftOut, tell }: WholeFolderWatchOptions): { close(): void } {
  const folders = new Set<string>();
  const waiting = new Map<string, Waiting>();
  const watches = new Map<string, fs.FSWatcher>();
  /** Where linked folders really are, and under which name they are watched. */
  const linked = new Map<string, string>();
  let isListed = false;
  let isClosed = false;
  let again: NodeJS.Timeout | null = null;

  const lostCount = () => {
    for (const { timer } of waiting.values()) clearTimeout(timer);
    waiting.clear();
    tell('addDir', root);
  };

  const forget = (folder: string) => {
    folders.delete(folder);
    watches.get(folder)?.close();
    watches.delete(folder);
    for (const [real, at] of linked) if (at === folder) linked.delete(real);
  };

  /** Everything under `start`, which is told of when `isNews`. */
  const list = async (start: string, isNews: boolean): Promise<void> => {
    const todo = [start];
    let told = 0;
    const one = async (folder: string) => {
      const entries = await fsPromises.readdir(path.join(root, folder), { withFileTypes: true }).catch(() => []);
      for (const entry of entries) {
        const at = path.join(folder, entry.name);
        if (isClosed || isLeftOut(at)) continue;
        const isFolder = entry.isDirectory() || (entry.isSymbolicLink() && await followLink(at));
        if (isFolder && !folders.has(at)) {
          folders.add(at);
          todo.push(at);
        }
        if (isNews && told++ < MOST_WAITING) tell(isFolder ? 'addDir' : 'add', path.join(root, at));
      }
    };
    while (todo.length > 0 && !isClosed) await Promise.all(todo.splice(0, FOLDERS_AT_ONCE).map(one));
  };

  /** Whether a link leads to a folder that is to be told of. One outside this folder gets a watch of its own. */
  const followLink = async (at: string): Promise<boolean> => {
    try {
      const full = path.join(root, at);
      if (!(await fsPromises.stat(full)).isDirectory()) return false;
      const [real, realRoot] = await Promise.all([fsPromises.realpath(full), fsPromises.realpath(root)]);
      // A folder kept online (OneDrive) looks like a link, and leads to itself.
      if (path.relative(realRoot, real) === at) return true;
      // Into this folder, or to one around it: what is there has its own name here, and following would go round for ever.
      if (isWithin(real, realRoot) || isWithin(realRoot, real) || linked.has(real)) return false;
      if (isClosed) return false;
      linked.set(real, at);
      watch(at);
      return true;
    } catch {
      return false; // it leads nowhere
    }
  };

  const look = async (at: string, seen: Waiting): Promise<void> => {
    const full = path.join(root, at);
    const now = await fsPromises.stat(full).catch((error: NodeJS.ErrnoException) => error);
    if (isClosed || waiting.get(at) !== seen) return; // something more happened meanwhile
    if (now instanceof Error) {
      waiting.delete(at);
      if (now.code !== 'ENOENT' && now.code !== 'ENOTDIR') return tell('change', full); // there, and somebody has it open
      // Before the folders are listed a name without an ending may be one: said as such, the page looks for itself.
      if (!folders.has(at) && (isListed || path.extname(at))) return tell('unlink', full);
      for (const folder of folders) {
        if (folder !== at && !folder.startsWith(at + path.sep)) continue;
        forget(folder);
        if (folder !== at) tell('unlinkDir', path.join(root, folder));
      }
      return tell('unlinkDir', full);
    }
    if (now.isDirectory()) {
      waiting.delete(at);
      if (!seen.isNamed && folders.has(at)) return; // something in it changed, and is told of by itself
      for (const folder of folders) if (folder === at || folder.startsWith(at + path.sep)) forget(folder); // another one stands in its place
      if ((await fsPromises.lstat(full).catch(() => null))?.isSymbolicLink() && !(await followLink(at))) return;
      folders.add(at);
      tell('addDir', full);
      return list(at, true);
    }
    if (seen.size !== now.size) {
      seen.size = now.size;
      seen.timer = setTimeout(() => void look(at, seen), QUIET_MS);
      return;
    }
    waiting.delete(at);
    tell(seen.isNamed ? 'add' : 'change', full);
  };

  const hear = (at: string, isNamed: boolean) => {
    if (isLeftOut(at)) return;
    const before = waiting.get(at);
    if (before) clearTimeout(before.timer);
    else if (waiting.size >= MOST_WAITING) return lostCount();
    const seen: Waiting = { isNamed: isNamed || Boolean(before?.isNamed), size: before?.size ?? null, timer: setTimeout(() => void look(at, seen), QUIET_MS) };
    waiting.set(at, seen);
  };

  /** `under`: a linked folder, or '' for the folder itself. */
  const watch = (under: string) => {
    const made = fs.watch(path.join(root, under), { recursive: true }, (event, name) => {
      if (isClosed) return;
      if (name) hear(path.join(under, name), event === 'rename');
      else lostCount();
    });
    made.on('error', (error) => {
      console.warn('[wholeFolderWatch] stopped', under || root, error);
      made.close();
      watches.delete(under);
      if (under === '' && !isClosed) again = setTimeout(beginAgain, AGAIN_MS);
    });
    watches.set(under, made);
  };

  const beginAgain = () => {
    if (isClosed) return;
    try {
      watch('');
      lostCount(); // whatever happened in between
    } catch {
      again = setTimeout(beginAgain, AGAIN_MS);
    }
  };

  watch('');
  void list('', false).then(() => { isListed = true; });

  return {
    close() {
      isClosed = true;
      if (again) clearTimeout(again);
      for (const { timer } of waiting.values()) clearTimeout(timer);
      waiting.clear();
      for (const each of watches.values()) each.close();
      watches.clear();
    },
  };
}
