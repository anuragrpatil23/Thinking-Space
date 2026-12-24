// ⚠ SECURITY-CRITICAL — the one file in the vault an engine asks for (enginesBlock.ts), read and
// written inside main. The path may have come from a page through a careless engine, so it is held
// tighter than the vault's own handlers: vaultPathGuardBlock first, then where the path really
// leads. An engine is never told where the vault is. For user-requested changes: explain the risk
// in plain language and get an explicit yes first (docs/contracts/SECURITY.md § Security-critical files).
import { BrowserWindow, session } from 'electron';
import { constants, type Stats } from 'fs';
import * as fsPromises from 'fs/promises';
import * as path from 'path';
import { types } from 'util';
import { atomicWriteBytesBlock } from './atomicWriteBlock';
import type { EngineVaultFileBlock } from './engineTypesBlock';
import { getProfileAppPartitionBlock, listProfilesBlock, resolveProfileVaultRootBlock } from './profileRegistryBlock';
import { isInsideFolderBlock, resolveVaultChangeBlock } from './vaultPathGuardBlock';

/** What main reads of a tab's document at most (tabServicesIpcBlock.ts); vault:write itself has no limit. */
const MAX_BYTES = 200 * 1024 * 1024;
const MAX_PATH = 1024;
/** A folder of this name is known as old copies: where two notes claim one key, the one in it gives way (backupFolderBlock.ts). */
const COPIES = 'backups';

const codeOf = (error: unknown): string => String((error as NodeJS.ErrnoException | null)?.code ?? '');
const isMissing = (error: unknown): boolean => codeOf(error) === 'ENOENT';

/** The system's own message has the whole path in it, and what an engine throws reaches the page. */
async function plainly<T>(work: Promise<T>, words: string): Promise<T> {
  try {
    return await work;
  } catch (error) {
    throw Object.assign(new Error(`${words} (${codeOf(error) || 'unknown'}).`), { code: codeOf(error) });
  }
}

/** The vault of the one profile with an open window. An engine is not told which window called it, so
 *  with two profiles open there is no telling whose vault is meant: refused, never guessed. */
function openVaultRootBlock(): string {
  const shown = new Set(BrowserWindow.getAllWindows().filter(window => !window.isDestroyed()).map(window => window.webContents.session));
  const open = listProfilesBlock().filter((profile) => {
    const partition = getProfileAppPartitionBlock(profile.id);
    return shown.has(partition ? session.fromPartition(partition) : session.defaultSession);
  });
  if (open.length > 1) throw new Error('Windows of more than one profile are open, so it is not clear which vault is meant. Close the others and try again.');
  const root = open.length === 1 ? resolveProfileVaultRootBlock(open[0]) : null;
  // A root that is not a full path is a page's own marker, not a folder
  if (!root || !path.isAbsolute(root)) throw new Error('No vault is open.');
  return root;
}

/** Hidden files and folders are other programs' own. Some disks leave out characters that do not show when they compare names. */
const isHiddenPart = (part: string): boolean => part.replace(/\p{Cf}/gu, '').normalize('NFKC').startsWith('.');

/** Only a path that means the same on every system: `a/b.xlsx`. */
function assertPlainPathBlock(relPath: unknown): asserts relPath is string {
  if (typeof relPath !== 'string' || !relPath || relPath.length > MAX_PATH || /[\p{Cc}\p{Cs}\\:]/u.test(relPath)) throw new Error('A file in the vault needs a plain path, such as "Money/plan.xlsx".');
  for (const part of relPath.split('/')) {
    if (!part || part === '.' || part === '..') throw new Error('A file in the vault needs a path from the vault, without "..".');
    if (isHiddenPart(part)) throw new Error('Hidden files and folders are not opened to an engine.');
    if (/[. ]$/.test(part)) throw new Error('A name that ends in a dot or a space is another name on some computers.');
  }
}

/** Where a path leads, through every link. A link to nothing is refused: what it names could be anywhere. */
async function realPlaceBlock(full: string): Promise<string> {
  for (let existing = full; ; existing = path.dirname(existing)) {
    try {
      return path.join(await fsPromises.realpath(existing), path.relative(existing, full));
    } catch (error) {
      if (!isMissing(error)) throw error;
      const isLink = await fsPromises.lstat(existing).then(() => true, (reason) => { if (isMissing(reason)) return false; throw reason; });
      if (isLink) throw new Error('That path goes through a link that leads nowhere.');
    }
  }
}

/** The file's real place, checked twice: as it was asked for, and as the disk spells it. */
async function placeBlock(root: string, relPath: string): Promise<string> {
  const full = resolveVaultChangeBlock(root, relPath);
  // A vault that is not there (a disk taken out) is never made anew by a write
  const realRoot = await plainly(fsPromises.realpath(root), 'The vault folder is not there');
  const real = await realPlaceBlock(full).catch((error) => {
    throw codeOf(error) ? new Error(`"${relPath}" cannot be reached (${codeOf(error)}).`) : error;
  });
  if (!isInsideFolderBlock(realRoot, real)) throw new Error('That path leads out of the vault.');
  const inside = path.relative(realRoot, real);
  if (inside.split(path.sep).some(isHiddenPart)) throw new Error('Hidden files and folders are not opened to an engine.');
  resolveVaultChangeBlock(root, inside);
  return real;
}

const changed = (relPath: string) => new Error(`"${relPath}" was changed by something else just now. Try again.`);
const isSame = (a: Stats, b: Stats) => a.ino === b.ino && a.dev === b.dev && a.size === b.size && a.mtimeMs === b.mtimeMs;

/** The file as it is, or null when there certainly is none. Read from the file that was opened, which must be the one at that place. */
async function readWholeBlock(root: string, relPath: string): Promise<{ bytes: Uint8Array; stat: Stats } | null> {
  const real = await placeBlock(root, relPath);
  const words = `"${relPath}" is there but could not be read`;
  let handle: fsPromises.FileHandle;
  try {
    // Never through a link put there since, and never waiting on a pipe
    handle = await fsPromises.open(real, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  } catch (error) {
    if (isMissing(error)) return null;
    throw new Error(`${words} (${codeOf(error)}).`);
  }
  try {
    const stat = await plainly(handle.stat(), words);
    if (!stat.isFile()) throw new Error(`"${relPath}" is not a file.`);
    if (stat.size > MAX_BYTES) throw new Error(`"${relPath}" is over 200 MB.`);
    const bytes = new Uint8Array(await plainly(handle.readFile(), words));
    const now = await fsPromises.stat(real).catch(() => null);
    if (await placeBlock(root, relPath) !== real || !now || !isSame(stat, now)) throw changed(relPath);
    return { bytes, stat };
  } finally {
    await handle.close();
  }
}

/** Writes one file whole or not at all, making its folder when it is missing. */
async function putBlock(root: string, relPath: string, bytes: Uint8Array, mode?: number): Promise<void> {
  const words = `"${relPath}" could not be written`;
  const real = await placeBlock(root, relPath);
  await plainly(fsPromises.mkdir(path.dirname(real), { recursive: true }), words);
  // Asked again now that every folder is there, right before the write
  if (await placeBlock(root, relPath) !== real) throw changed(relPath);
  await plainly(atomicWriteBytesBlock(real, bytes, mode), words);
}

/** `Money/plan.xlsx` → `Money/backups/plan 2026-12-24 15.30.12.xlsx`, a name nothing has yet. */
async function freeCopyPathBlock(root: string, relPath: string, now: Date): Promise<string> {
  const { dir, name, ext } = path.posix.parse(relPath);
  const two = (value: number) => String(value).padStart(2, '0');
  const at = `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())} ${two(now.getHours())}.${two(now.getMinutes())}.${two(now.getSeconds())}`;
  for (let nth = 1; ; nth += 1) {
    const copy = path.posix.join(dir, COPIES, `${name} ${at}${nth > 1 ? ` ${nth}` : ''}${ext}`);
    const real = await placeBlock(root, copy);
    const isFree = await plainly(fsPromises.lstat(real).then(() => false, (error) => { if (isMissing(error)) return true; throw error; }), `"${copy}" could not be looked at`);
    if (isFree) return copy;
  }
}

/** One write at a time, so that of two that keep a copy each keeps what the other wrote. */
let turn: Promise<unknown> = Promise.resolve();

export function engineVaultFileBlock(relPath: string): EngineVaultFileBlock {
  assertPlainPathBlock(relPath);
  const root = openVaultRootBlock();
  resolveVaultChangeBlock(root, relPath);
  // What was read from one vault is never written into the next
  const assertStillOpen = () => { if (openVaultRootBlock() !== root) throw new Error('Another vault is open now. Ask for the file again.'); };

  async function write(bytes: Uint8Array, keepCopy: boolean): Promise<{ copy?: string }> {
    assertStillOpen();
    const real = await placeBlock(root, relPath);
    const there = await fsPromises.stat(real).catch((error) => { if (isMissing(error)) return null; throw new Error(`"${relPath}" cannot be reached (${codeOf(error)}).`); });
    if (there && !there.isFile()) throw new Error(`"${relPath}" is not a file.`);
    const old = keepCopy ? await readWholeBlock(root, relPath) : null;
    if (!old) {
      await putBlock(root, relPath, bytes);
      return {};
    }
    const copy = await freeCopyPathBlock(root, relPath, new Date());
    await putBlock(root, copy, old.bytes, old.stat.mode & 0o777);
    // The copy must be of what is replaced, not of what was there before another program saved
    const now = await fsPromises.stat(real).catch(() => null);
    if (!now || !isSame(old.stat, now)) throw changed(relPath);
    assertStillOpen();
    await putBlock(root, relPath, bytes);
    return { copy };
  }

  return {
    async read() {
      assertStillOpen();
      const found = await readWholeBlock(root, relPath);
      if (!found) throw Object.assign(new Error(`There is no file at "${relPath}".`), { code: 'ENOENT' });
      return found.bytes;
    },
    async write(bytes, { keepCopy = false } = {}) {
      if (!(types.isUint8Array(bytes))) throw new Error('A file is written as bytes (Uint8Array).');
      if (bytes.byteLength > MAX_BYTES) throw new Error('That is over 200 MB, which is too much to write.');
      const mine = turn.then(() => write(bytes, keepCopy));
      turn = mine.catch(() => undefined);
      return mine;
    },
  };
}
