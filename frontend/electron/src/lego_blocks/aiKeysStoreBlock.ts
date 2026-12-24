// ⚠ SECURITY-CRITICAL — the file the AI keys are kept in on the Mac, encrypted by
// safeStorage. Never log a value. The file itself: encryptedStoreBlock.ts.
//
// Each profile has its own file, because each profile's window had its own keys
// before they moved here (2026-12-22): one shared file would let one profile's
// key replace another's.

import { app } from 'electron';
import * as fsPromises from 'fs/promises';
import * as path from 'path';
import { cleanAiKeysDocBlock, type AiKeysStoreBlock } from './aiKeysCoreBlock';
import { createEncryptedStoreBlock } from './encryptedStoreBlock';
import { DEFAULT_PROFILE_ID_BLOCK } from './profileRegistryBlock';

/** The default profile's file has no id in its name. */
function nameOf(profileId: string): string {
  if (!/^[\w-]{1,80}$/.test(profileId)) throw new Error('That profile is not valid.');
  return profileId === DEFAULT_PROFILE_ID_BLOCK ? 'ai-credentials.v1.json' : `ai-credentials.${profileId}.v1.json`;
}

export function aiKeysStoreForBlock(profileId: string): AiKeysStoreBlock {
  const store = createEncryptedStoreBlock<{ keys?: unknown; updatedAt: string }>(nameOf(profileId), 'saved AI keys');
  return {
    async read() {
      const state = await store.read();
      return state && cleanAiKeysDocBlock(state.keys);
    },
    write: doc => store.write({ keys: doc, updatedAt: new Date().toISOString() }),
    setAside: store.setAside,
  };
}

/** A deleted profile takes its keys with it, set-aside files included. */
export async function deleteAiKeysOfProfileBlock(profileId: string): Promise<void> {
  const own = nameOf(profileId);
  const folder = path.join(app.getPath('userData'), 'secure-storage');
  const names = await fsPromises.readdir(folder).catch(() => [] as string[]);
  await Promise.all(names
    .filter(name => name === own || name.startsWith(`${own}.`) || name.startsWith(`.${own}.`)) // set aside; cut off while it was written
    .map(name => fsPromises.rm(path.join(folder, name), { force: true })));
}
