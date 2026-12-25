/**
 * Crash-safe file writes for the vault. See docs/contracts/DURABILITY.md.
 *
 * `fs.writeFile` opens with `O_TRUNC`: it empties the target *before* writing
 * the new bytes. A crash, power loss, or kill inside that window does not cost
 * the user their newest keystrokes — it costs the **entire file**, including
 * text that had been safely on disk for hours. The composer auto-saves every
 * 1200ms, so the app sat inside that window more or less continuously.
 *
 * The shape below (write temp -> fsync -> rename) was already in this codebase
 * on 2026-08-22, at `index.ts`'s Excalidraw plugin installer — a disposable
 * downloaded asset had crash-safe writes and the user's notes did not.
 *
 * Rename is atomic only *within a filesystem*, so the temp must live in the
 * same directory as its target, never in os.tmpdir().
 */

import * as fs from 'fs';
import * as fsPromises from 'fs/promises';
import * as path from 'path';
import { inFileTurnBlock } from './fileTurnBlock';

/** Temps are dot-prefixed (hidden from Finder and from vault walks that skip
 *  dotfiles) and carry a distinctive infix so the vault watcher can ignore
 *  them and the startup sweep can recognise its own leftovers. Exported so
 *  `vaultWatcherBlock` and the sweep share one definition rather than two
 *  regexes that drift. */
export const ATOMIC_TMP_INFIX_BLOCK = '.thinkspc-tmp-';

/** Matches a temp file produced by `atomicWriteFileBlock`, by basename or by
 *  full path. Deliberately anchored on the infix + a trailing token so a real
 *  note called `.thinkspc-tmp-notes.md` is not mistaken for scratch. */
export const ATOMIC_TMP_PATTERN_BLOCK =
  /(^|[\\/])\.[^\\/]*\.thinkspc-tmp-[0-9]+-[0-9]+-[0-9a-z]+$/;

export function isAtomicTempPathBlock(candidate: string): boolean {
  return ATOMIC_TMP_PATTERN_BLOCK.test(candidate);
}

/** The path a temp file was on its way to becoming, or `null` if the name is
 *  not one of ours. Used by the sweep — see `sweepAtomicTempsBlock`. */
export function atomicTargetFromTempBlock(tempPath: string): string | null {
  if (!isAtomicTempPathBlock(tempPath)) return null;
  const dir = path.dirname(tempPath);
  const base = path.basename(tempPath);
  const infixAt = base.lastIndexOf(ATOMIC_TMP_INFIX_BLOCK);
  if (infixAt <= 0) return null;
  const target = base.slice(1, infixAt);
  return dir === '.' ? target : path.join(dir, target);
}

let tempCounterBlock = 0;

/** The scratch path a write to `targetFullPath` will use. Exported so a test
 *  can assert it against `ATOMIC_TMP_PATTERN_BLOCK` directly — the generator
 *  and the watcher's ignore rule are the pair that must not drift, and
 *  observing it via `fs.watch` is racy enough to be useless as a guard. */
export function atomicTempPathBlock(targetFullPath: string): string {
  tempCounterBlock += 1;
  const dir = path.dirname(targetFullPath);
  const base = path.basename(targetFullPath);
  const token = Math.random().toString(36).slice(2, 10);
  return path.join(dir, `.${base}${ATOMIC_TMP_INFIX_BLOCK}${process.pid}-${tempCounterBlock}-${token}`);
}

/** Follow an existing symlink to its real path.
 *
 *  `writeFile` follows symlinks and writes *through* them; a rename would
 *  replace the link with a regular file. Resolving here keeps behaviour
 *  identical to what this codebase did before atomic writes, which matters
 *  because vaults do contain symlinked folders. It widens nothing: the
 *  pre-existing write already reached the same inode.
 *
 *  Note the security boundary is unchanged and still lexical — see
 *  `vaultPathGuardBlock.resolveInsideVaultBlock`, which callers must apply
 *  first. This function does not authorize anything. */
async function resolveWriteTargetBlock(targetFullPath: string): Promise<string> {
  try {
    const stat = await fsPromises.lstat(targetFullPath);
    if (!stat.isSymbolicLink()) return targetFullPath;
    return await fsPromises.realpath(targetFullPath);
  } catch {
    // Missing target is the common case for a new note.
    return targetFullPath;
  }
}

/** What the target is, for the new file to take over.
 *
 *  `writeFile` on an existing file keeps its mode and its creation date; rename
 *  installs the temp's instead. Without this, every save would quietly reset a
 *  file the user had chmod'd, and a note of last year was "created" today. */
async function existingFileBlock(targetFullPath: string): Promise<{ mode: number; bornMs: number } | null> {
  try {
    const { mode, birthtimeMs } = await fsPromises.stat(targetFullPath);
    return { mode: mode & 0o777, bornMs: birthtimeMs };
  } catch {
    return null;
  }
}

/** Gives a new file the creation date of the one it replaces. No call sets that date, but macOS moves it back to
 *  a "changed" date that is before it; elsewhere this does nothing. A date is not worth a save: failure is ignored. */
async function keepBirthBlock(handle: fsPromises.FileHandle, bornMs: number): Promise<void> {
  if (process.platform !== 'darwin' || !(bornMs > 0)) return;
  try {
    const { atimeMs, mtimeMs, birthtimeMs } = await handle.stat();
    if (bornMs >= birthtimeMs) return;
    try { await handle.utimes(atimeMs / 1000, bornMs / 1000); } finally { await handle.utimes(atimeMs / 1000, mtimeMs / 1000); }
  } catch {
    // Ignored on purpose — see above.
  }
}

/** Best-effort fsync of the containing directory, so the *rename* itself is
 *  durable and not just the bytes. Failure is ignored: not every platform or
 *  filesystem permits opening a directory for sync, and a missing dir-sync
 *  degrades to "the rename might be lost on power loss", which is still
 *  strictly better than a truncated file. */
async function syncDirectoryBlock(dir: string): Promise<void> {
  let handle: fsPromises.FileHandle | null = null;
  try {
    handle = await fsPromises.open(dir, 'r');
    await handle.sync();
  } catch {
    // Ignored on purpose — see above.
  } finally {
    await handle?.close().catch(() => {});
  }
}

/** Directories already swept for stale temps this session.
 *
 *  Sweeping the whole vault at startup would be a 20k-file walk to find, in the
 *  normal case, nothing. Sweeping on first write into a directory costs one
 *  `readdir` per directory the user actually saves into — a handful per session
 *  — and covers the realistic case exactly: the app died writing today's note,
 *  and the next thing you do is write today's note again. */
const sweptDirsBlock = new Set<string>();

async function writeAtomicBlock(
  targetFullPath: string,
  data: string | Uint8Array,
  encoding: BufferEncoding | null,
  givenMode?: number,
  /** Puts the finished temp in the target's place. Throws when it must not. */
  swap: (tempPath: string, resolvedTarget: string) => Promise<void> = (tempPath, resolvedTarget) => fsPromises.rename(tempPath, resolvedTarget),
): Promise<void> {
  const resolvedTarget = await resolveWriteTargetBlock(targetFullPath);
  const dir = path.dirname(resolvedTarget);
  await fsPromises.mkdir(dir, { recursive: true });

  if (!sweptDirsBlock.has(dir)) {
    // Marked before awaiting so concurrent writes into the same directory
    // don't each queue their own sweep.
    sweptDirsBlock.add(dir);
    await sweepAtomicTempsBlock(dir);
  }

  const existing = await existingFileBlock(resolvedTarget);
  const mode = givenMode ?? existing?.mode ?? null;
  const tempPath = atomicTempPathBlock(resolvedTarget);

  let handle: fsPromises.FileHandle | null = null;
  try {
    handle = await fsPromises.open(tempPath, 'wx', givenMode);
    if (typeof data === 'string') {
      await handle.writeFile(data, encoding ?? 'utf-8');
    } else {
      await handle.writeFile(data);
    }
    if (existing) await keepBirthBlock(handle, existing.bornMs);
    // The whole point. Without this the rename can land before the bytes do,
    // and a power loss leaves a correctly-named, empty or partial file — the
    // exact failure atomicity was supposed to remove.
    await handle.sync();
    await handle.close();
    handle = null;

    if (mode !== null) await fsPromises.chmod(tempPath, mode);
    await swap(tempPath, resolvedTarget);
  } catch (err) {
    await handle?.close().catch(() => {});
    await fsPromises.unlink(tempPath).catch(() => {});
    throw err;
  }

  await syncDirectoryBlock(dir);
}

/** Atomically write text. Replaces `fsPromises.writeFile(full, data, 'utf-8')`.
 *  With a `mode` the file has it from its first moment, also one that had
 *  another; without, a file that is there keeps its own. */
export async function atomicWriteFileBlock(
  targetFullPath: string,
  data: string,
  encoding: BufferEncoding = 'utf-8',
  mode?: number,
): Promise<void> {
  await writeAtomicBlock(targetFullPath, data, encoding, mode);
}

/** Atomically write bytes. Replaces `fsPromises.writeFile(full, bytes)`. */
export async function atomicWriteBytesBlock(
  targetFullPath: string,
  data: Uint8Array,
  mode?: number,
): Promise<void> {
  await writeAtomicBlock(targetFullPath, data, null, mode);
}

/** What a refused write says. Only an error's words cross to the page, so it knows the refusal by this. */
export const FILE_CHANGED_MARK_BLOCK = 'VAULT_FILE_CHANGED';

function fileChangedErrorBlock(isGone: boolean): Error {
  return new Error(`${FILE_CHANGED_MARK_BLOCK}${isGone ? ' (gone)' : ''}: something else changed this file, so it was not written.`);
}

/** Which version of a file is there, without its content: a stat never waits for iCloud to bring it. Null when there is none. */
function versionOfBlock(stat: fs.BigIntStats | undefined): string | null {
  return stat ? [stat.dev, stat.ino, stat.size, stat.mtimeNs, stat.ctimeNs].join(' ') : null;
}

const LOOKS_BLOCK = 5;

/**
 * Writes only over the text (or bytes) the caller read; with `expected` null, only where no file is.
 * Otherwise throws with `FILE_CHANGED_MARK_BLOCK`, and what is there stays.
 *
 * The file is read and compared without holding up the app: it may still be in iCloud, or on a slow
 * disk. Then, in one step nothing in this process comes between, the same file must still be there
 * and the new one takes its place. Our own programs, the app and each `thinkspc`, take turns at that step
 * (`fileTurnBlock.ts`); another program has some microseconds left. A file that was only touched (iCloud, a tag) is read again.
 */
export async function atomicWriteIfUnchangedBlock(
  targetFullPath: string,
  data: string | Uint8Array,
  expected: string | Uint8Array | null,
): Promise<void> {
  // Before anything is made: a folder that is gone is not made again for a file that was in it.
  if (expected !== null && !fs.existsSync(targetFullPath)) throw fileChangedErrorBlock(true);
  await writeAtomicBlock(targetFullPath, data, typeof data === 'string' ? 'utf-8' : null, undefined, async (tempPath, target) => {
    const versionNow = () => versionOfBlock(fs.statSync(target, { bigint: true, throwIfNoEntry: false }));
    if (expected === null) {
      await inFileTurnBlock(target, () => {
        if (fs.lstatSync(target, { throwIfNoEntry: false })) throw fileChangedErrorBlock(false);
        fs.renameSync(tempPath, target);
      });
      return;
    }
    for (let look = 0; look < LOOKS_BLOCK; look++) {
      const version = versionNow();
      if (version === null) throw fileChangedErrorBlock(true);
      const there = await fsPromises.readFile(target).catch((error: NodeJS.ErrnoException) => {
        throw error.code === 'ENOENT' ? fileChangedErrorBlock(true) : error;
      });
      // Another encoding: what the page was given has lost some of its letters already, and saving would lose them here.
      if (typeof expected === 'string' && !Buffer.from(there.toString('utf-8')).equals(there)) {
        throw new Error('This file is not plain UTF-8 text. Saving would damage it, so it was not saved.');
      }
      // Text is compared as the page was given it: decoded the way `vault:read` does.
      const isSame = typeof expected === 'string' ? there.toString('utf-8') === expected : there.equals(expected);
      if (!isSame) throw fileChangedErrorBlock(false);
      const isWritten = await inFileTurnBlock(target, () => {
        if (versionNow() !== version) return false;
        fs.renameSync(tempPath, target);
        return true;
      });
      if (isWritten) return;
    }
    throw new Error('Something else keeps changing this file, so it was not written just now.');
  });
}

/** What a page asks for: with `expected` left out whatever is there is replaced. */
export function atomicWriteForPageBlock(targetFullPath: string, data: string | Uint8Array, expected: string | Uint8Array | null | undefined): Promise<void> {
  if (expected !== undefined) return atomicWriteIfUnchangedBlock(targetFullPath, data, expected);
  return typeof data === 'string' ? atomicWriteFileBlock(targetFullPath, data) : atomicWriteBytesBlock(targetFullPath, data);
}

/** The same write, step for step, for code that cannot wait: small files only
 *  (settings, a schedule, a script), since nothing else runs meanwhile. */
export function atomicWriteFileSyncBlock(targetFullPath: string, data: string | Uint8Array, mode?: number): void {
  let target = targetFullPath;
  try {
    if (fs.lstatSync(target).isSymbolicLink()) target = fs.realpathSync(target);
  } catch {
    // Not there yet.
  }
  const dir = path.dirname(target);
  fs.mkdirSync(dir, { recursive: true });
  if (!sweptDirsBlock.has(dir)) {
    sweptDirsBlock.add(dir);
    void sweepAtomicTempsBlock(dir);
  }
  let finalMode = mode;
  try {
    finalMode ??= fs.statSync(target).mode & 0o777;
  } catch {
    // A new file, with the mode a new file gets.
  }
  const tempPath = atomicTempPathBlock(target);
  let fd: number | null = null;
  try {
    fd = fs.openSync(tempPath, 'wx', mode);
    fs.writeFileSync(fd, data);
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = null;
    if (finalMode !== undefined) fs.chmodSync(tempPath, finalMode);
    fs.renameSync(tempPath, target);
  } catch (err) {
    try { if (fd !== null) fs.closeSync(fd); } catch { /* closed already */ }
    try { fs.unlinkSync(tempPath); } catch { /* was never made */ }
    throw err;
  }
  try {
    const folder = fs.openSync(dir, 'r');
    try { fs.fsyncSync(folder); } finally { fs.closeSync(folder); }
  } catch {
    // As in syncDirectoryBlock: not every filesystem allows it.
  }
}

/** The temp's name carries the process that made it. While that one runs (the
 *  app, the command line) the write may still be going on. */
function writerIsRunningBlock(tempName: string): boolean {
  const pid = Number(tempName.slice(tempName.lastIndexOf(ATOMIC_TMP_INFIX_BLOCK) + ATOMIC_TMP_INFIX_BLOCK.length).split('-')[0]);
  if (!Number.isInteger(pid) || pid <= 1) return false; // 1: made on a phone, which has no such number
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM';
  }
}

/** Remove temps left behind by a process that died mid-write.
 *
 *  Only deletes a temp **whose target exists**. On this backend the target
 *  always survives — rename overwrites in place — so the check is nearly always
 *  true here. It matters because the renderer's Capacitor backend cannot
 *  overwrite on rename and has to remove the target first; in that window the
 *  temp is the *only* copy of the file, and sweeping it would be precisely the
 *  loss this module exists to prevent. Same rule everywhere, so the dangerous
 *  case cannot be reintroduced by someone reading only the easy backend.
 *
 *  Returns the number removed. Never throws: a failed sweep must not block
 *  startup. */
export async function sweepAtomicTempsBlock(dir: string): Promise<number> {
  let removed = 0;
  let entries: string[];
  try {
    entries = await fsPromises.readdir(dir);
  } catch {
    return 0;
  }
  for (const entry of entries) {
    if (!isAtomicTempPathBlock(entry)) continue;
    const target = atomicTargetFromTempBlock(entry);
    if (!target || writerIsRunningBlock(entry)) continue;
    try {
      // The target is what makes this temp disposable. No target, no sweep.
      await fsPromises.stat(path.join(dir, target));
    } catch {
      continue;
    }
    try {
      await fsPromises.unlink(path.join(dir, entry));
      removed += 1;
    } catch {
      // Another process may have cleaned it up first.
    }
  }
  return removed;
}
