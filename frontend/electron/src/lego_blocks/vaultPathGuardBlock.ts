// ⚠ SECURITY-CRITICAL — the vault boundary. Weakening this file gives a
// compromised renderer read/write access to the entire disk. For
// user-requested changes: explain the risk in plain language and get an
// explicit yes first (docs/contracts/SECURITY.md § Security-critical files).
//
// Central authorization gate for renderer-supplied vault roots.
//
// Every vault IPC handler receives `vaultRoot` from the renderer and, before
// this block existed, trusted it blindly — a renderer bug (or injected script)
// could pass `/` and read/write/walk the entire disk under the app's TCC
// identity. That is both a security hole and the reason macOS piles up
// permission prompts: any stray access to Desktop/Documents/Downloads/iCloud
// attributes to Thinking Space.
//
// The trust anchor is the main process itself. A root is authorized only if
// it entered through a main-side flow:
//   - the persisted vault root (userData/state/vault-root.json), or
//   - a folder the user picked in the native `vault:selectFolder` dialog, or
//   - a root `vault:root:setPersisted` was asked to persist that is already
//     one of the above, or that the user confirmed in a native dialog (the one
//     case: an old install's root that only ever lived in localStorage).
// Anything else is rejected. The renderer can never authorize a path by naming it. The set is session-scoped and additive; switching
// vaults keeps the old root valid until relaunch, which is fine — both were
// user-chosen.

import * as fs from 'fs';
import * as path from 'path';

import { readPersistedVaultRootBlock } from './vaultRootPersistenceBlock';

const authorizedRootsBlock = new Set<string>();

/** Record a user-chosen vault root as valid for this session. No-op for
 *  empty/non-string values so call sites can pass through unchecked input. */
export function authorizeVaultRootBlock(root: string | null | undefined): void {
  if (typeof root !== 'string') return;
  const trimmed = root.trim();
  if (!trimmed) return;
  authorizedRootsBlock.add(path.resolve(trimmed));
}

/** True when this root already entered through a main-side flow (see the
 *  header). Never authorizes anything: it only answers. */
export function isAuthorizedVaultRootBlock(vaultRoot: unknown): boolean {
  if (typeof vaultRoot !== 'string' || !vaultRoot.trim()) return false;
  const resolved = path.resolve(vaultRoot.trim());
  if (authorizedRootsBlock.has(resolved)) return true;
  const persisted = readPersistedVaultRootBlock();
  return typeof persisted === 'string' && persisted.trim().length > 0 && path.resolve(persisted.trim()) === resolved;
}

/** Validate a renderer-supplied vault root and return its resolved absolute
 *  path. Falls back to the persisted root for calls that arrive before any
 *  authorize (e.g. first IPC after a cold start). Throws on anything else. */
export function assertAuthorizedVaultRootBlock(vaultRoot: string): string {
  if (typeof vaultRoot !== 'string' || !vaultRoot.trim()) {
    throw new Error('Vault root must be a non-empty string.');
  }
  const resolved = path.resolve(vaultRoot.trim());
  if (authorizedRootsBlock.has(resolved)) return resolved;

  const persisted = readPersistedVaultRootBlock();
  if (persisted) {
    authorizeVaultRootBlock(persisted);
    if (authorizedRootsBlock.has(resolved)) return resolved;
  }
  throw new Error(
    'Vault root is not authorized. Vault access is limited to the folder selected in Settings.',
  );
}

/** Resolve `targetPath` inside an authorized vault root, rejecting traversal.
 *  Containment uses path.relative, not startsWith, so a sibling directory
 *  sharing the root as a name prefix (e.g. `/vault-evil` vs `/vault`) fails. */
export function resolveInsideVaultBlock(vaultRoot: string, targetPath: string): string {
  const root = assertAuthorizedVaultRootBlock(vaultRoot);
  const resolved = path.resolve(root, targetPath);
  if (!isInsideFolderBlock(root, resolved)) throw new Error('Path traversal detected');
  return resolved;
}

/** True for the folder itself and anything below it. A file named `..notes.md` is inside; `../x` is not. */
export function isInsideFolderBlock(folder: string, target: string): boolean {
  const rel = path.relative(folder, target);
  return rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel);
}

/** Files in a vault that other programs act on: git runs what `.git` names, and Claude Code
 *  runs the hooks and servers in its project settings. A page that could write them could
 *  run a command on this Mac, so no vault write goes there. Any letter case: the disk ignores it. */
function isRunByOthersBlock(rel: string): boolean {
  const parts = rel.normalize('NFKC').toLowerCase().split(/[\\/]/);
  return parts.includes('.git')
    || parts.includes('.mcp.json')
    || parts.some((part, i) => part === '.claude' && (i === parts.length - 1 || /^settings(\.local)?\.json$/.test(parts[i + 1])));
}

/** The real place a path leads to, following links in the part of it that exists. */
function realPlaceBlock(full: string): string {
  let existing = full;
  while (path.dirname(existing) !== existing) {
    try {
      return path.join(fs.realpathSync(existing), path.relative(existing, full));
    } catch {
      existing = path.dirname(existing);
    }
  }
  return full;
}

/** `resolveInsideVaultBlock` for a call that writes, moves or deletes: also refuses the vault
 *  folder itself (deleting `''` would delete every note) and the files other programs act on,
 *  under their own name or through a link. */
export function resolveVaultChangeBlock(vaultRoot: string, targetPath: string): string {
  if (typeof targetPath !== 'string') throw new Error('A vault path must be text.');
  const root = assertAuthorizedVaultRootBlock(vaultRoot);
  const resolved = resolveInsideVaultBlock(vaultRoot, targetPath);
  if (resolved === root) throw new Error('The vault folder itself cannot be changed.');
  // Relative to the vault, so a vault that sits below a folder of such a name still works
  const real = path.relative(realPlaceBlock(root), realPlaceBlock(resolved));
  if (isRunByOthersBlock(path.relative(root, resolved)) || isRunByOthersBlock(real)) {
    throw new Error('The app does not change this: another program runs what is in it.');
  }
  return resolved;
}

/** Makes a folder in the vault. A save at the top of the vault asks for the vault folder itself,
 *  which is there: nothing to make, and no error. */
export async function makeVaultFolderBlock(vaultRoot: string, targetPath: string): Promise<void> {
  if (resolveInsideVaultBlock(vaultRoot, targetPath) === assertAuthorizedVaultRootBlock(vaultRoot)) return;
  await fs.promises.mkdir(resolveVaultChangeBlock(vaultRoot, targetPath), { recursive: true });
}
