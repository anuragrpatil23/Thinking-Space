// ⚠ SECURITY-CRITICAL — stores the GitHub access token via safeStorage. Never
// log it, return it to the renderer, or send it anywhere but api.github.com
// (githubLinkedSourceBlock.ts to read linked repos, githubThreadsBlock.ts for
// the issues of the person's own `threads` repository) and git's https fetches from github.com for the
// research sync (sfresearchClusterSyncBlock.ts, approved 2026-12-10: passed in a
// child's environment, never on a command line). The renderer can save or clear
// it and read back its last four characters, nothing more.
//
// Same shape as libraryCredentialStoreBlock.ts: one encrypted JSON envelope in
// userData, written atomically with mode 0600, unreadable ciphertext treated
// as empty so the next save replaces it.

import { app, safeStorage } from 'electron';
import * as fsPromises from 'fs/promises';
import * as path from 'path';

const STORE_RELATIVE_PATH = path.join('secure-storage', 'github-source.v1.json');

const storePath = () => path.join(app.getPath('userData'), STORE_RELATIVE_PATH);

/** A token's shape, checked before it is saved: no spaces, no control characters, a sane length. */
export function isGithubTokenShapeBlock(value: unknown): value is string {
  return typeof value === 'string' && value.length >= 20 && value.length <= 400 && /^[\w-]+$/.test(value);
}

/** The saved token, or null when none is saved (or it can't be read). Main only. */
export async function readGithubTokenBlock(): Promise<string | null> {
  if (!safeStorage.isEncryptionAvailable()) return null;
  let raw: string;
  try {
    raw = await fsPromises.readFile(storePath(), 'utf-8');
  } catch {
    return null;
  }
  try {
    const envelope = JSON.parse(raw) as { version?: unknown; ciphertextBase64?: unknown };
    if (envelope.version !== 1 || typeof envelope.ciphertextBase64 !== 'string') return null;
    const state = JSON.parse(safeStorage.decryptString(Buffer.from(envelope.ciphertextBase64, 'base64'))) as { token?: unknown };
    return isGithubTokenShapeBlock(state.token) ? state.token : null;
  } catch (error) {
    console.warn('[github-source] secure store unreadable, resetting on next save:', error instanceof Error ? error.message : 'unknown');
    return null;
  }
}

export async function saveGithubTokenBlock(input: unknown): Promise<void> {
  if (!safeStorage.isEncryptionAvailable()) throw new Error('Secure storage is unavailable on this device/runtime.');
  const token = typeof input === 'string' ? input.trim() : '';
  if (!isGithubTokenShapeBlock(token)) throw new Error('That does not look like a GitHub token.');
  const ciphertextBase64 = safeStorage.encryptString(JSON.stringify({ token, updatedAt: new Date().toISOString() })).toString('base64');
  const file = storePath();
  await fsPromises.mkdir(path.dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.tmp`;
  await fsPromises.writeFile(temp, JSON.stringify({ version: 1, ciphertextBase64 }), { encoding: 'utf-8', mode: 0o600 });
  await fsPromises.rename(temp, file);
}

export async function clearGithubTokenBlock(): Promise<void> {
  await fsPromises.rm(storePath(), { force: true });
}

/** "…a1b2": enough to recognise the token. */
export function githubTokenHintBlock(token: string | null): { saved: boolean; hint: string } {
  return { saved: Boolean(token), hint: token && token.length >= 12 ? `…${token.slice(-4)}` : '' };
}
