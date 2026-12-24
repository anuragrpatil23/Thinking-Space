// ⚠ SECURITY-CRITICAL — stores the GitHub access token via safeStorage. Never
// log it, return it to the renderer, or send it anywhere but api.github.com
// (githubLinkedSourceBlock.ts to read linked repos, githubThreadsBlock.ts for
// the issues of the person's threads repository), and to an engine built into this copy of the
// app (engineToolsBlock.ts), which may pass it to git for github.com in a child's environment, never
// on a command line. The renderer can save or clear
// it and read back its last four characters, nothing more.
//
// The file itself, and what happens when it cannot be read: encryptedStoreBlock.ts.

import { createEncryptedStoreBlock } from './encryptedStoreBlock';

const store = createEncryptedStoreBlock<{ token: string; updatedAt: string }>('github-source.v1.json', 'GitHub sign-in');

/** A token's shape, checked before it is saved: no spaces, no control characters, a sane length. */
export function isGithubTokenShapeBlock(value: unknown): value is string {
  return typeof value === 'string' && value.length >= 20 && value.length <= 400 && /^[\w-]+$/.test(value);
}

/** The saved token, or null when none is saved. Throws when one may be and cannot be read. Main only. */
export async function readGithubTokenBlock(): Promise<string | null> {
  const token = (await store.read())?.token;
  return isGithubTokenShapeBlock(token) ? token : null;
}

export async function saveGithubTokenBlock(input: unknown): Promise<void> {
  const token = typeof input === 'string' ? input.trim() : '';
  if (!isGithubTokenShapeBlock(token)) throw new Error('That does not look like a GitHub token.');
  await store.write({ token, updatedAt: new Date().toISOString() });
}

export async function clearGithubTokenBlock(): Promise<void> {
  await store.clear();
}

/** "…a1b2": enough to recognise the token. */
export function githubTokenHintBlock(token: string | null): { saved: boolean; hint: string } {
  return { saved: Boolean(token), hint: token && token.length >= 12 ? `…${token.slice(-4)}` : '' };
}
