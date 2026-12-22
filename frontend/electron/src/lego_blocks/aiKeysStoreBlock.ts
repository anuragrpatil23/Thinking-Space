// ⚠ SECURITY-CRITICAL — the file the AI keys are kept in on the Mac, encrypted by
// safeStorage. Never log a value. Same envelope as githubTokenStoreBlock.ts:
// userData/secure-storage, mode 0600, written to a temp file and renamed.
//
// Each profile has its own file, because each profile's window had its own keys
// before they moved here (2026-12-22): one shared file would let one profile's
// key replace another's.
//
// One more difference: a file that cannot be decrypted is an error, not "empty", and
// is renamed out of the way before a new one is written, never overwritten.

import { app, safeStorage } from 'electron';
import * as fsPromises from 'fs/promises';
import * as path from 'path';
import { cleanAiKeysDocBlock, type AiKeysStoreBlock } from './aiKeysCoreBlock';
import { DEFAULT_PROFILE_ID_BLOCK } from './profileRegistryBlock';

/** The default profile's file has no id in its name. */
function pathOf(profileId: string): string {
  if (!/^[\w-]{1,80}$/.test(profileId)) throw new Error('That profile is not valid.');
  const name = profileId === DEFAULT_PROFILE_ID_BLOCK ? 'ai-credentials.v1.json' : `ai-credentials.${profileId}.v1.json`;
  return path.join(app.getPath('userData'), 'secure-storage', name);
}

function assertEncryption(): void {
  if (!safeStorage.isEncryptionAvailable()) throw new Error("This Mac's Keychain is not available to the app.");
}

const isMissing = (error: unknown) => (error as NodeJS.ErrnoException | null)?.code === 'ENOENT';

export function aiKeysStoreForBlock(profileId: string): AiKeysStoreBlock {
  const file = pathOf(profileId);
  return {
    async read() {
      assertEncryption();
      let raw: string;
      try {
        raw = await fsPromises.readFile(file, 'utf-8');
      } catch (error) {
        if (isMissing(error)) return null;
        throw new Error('The saved AI keys could not be read.');
      }
      try {
        const envelope = JSON.parse(raw) as { version?: unknown; ciphertextBase64?: unknown };
        if (envelope.version !== 1 || typeof envelope.ciphertextBase64 !== 'string') throw new Error('format');
        const state = JSON.parse(safeStorage.decryptString(Buffer.from(envelope.ciphertextBase64, 'base64'))) as { keys?: unknown };
        return cleanAiKeysDocBlock(state.keys);
      } catch {
        throw new Error('The saved AI keys could not be unlocked.');
      }
    },

    async write(doc) {
      assertEncryption();
      const ciphertextBase64 = safeStorage.encryptString(JSON.stringify({ keys: doc, updatedAt: new Date().toISOString() })).toString('base64');
      await fsPromises.mkdir(path.dirname(file), { recursive: true });
      const temp = `${file}.${process.pid}.tmp`;
      await fsPromises.writeFile(temp, JSON.stringify({ version: 1, ciphertextBase64 }), { encoding: 'utf-8', mode: 0o600 });
      await fsPromises.rename(temp, file);
    },

    async setAside() {
      // With no encryption at all nothing can be saved, and the file may be fine: leave it.
      assertEncryption();
      await fsPromises.rename(file, `${file}.unreadable-${Date.now()}`).catch((error) => {
        if (!isMissing(error)) throw new Error('The saved AI keys could not be read.');
      });
    },
  };
}

/** A deleted profile takes its keys with it, set-aside files included. */
export async function deleteAiKeysOfProfileBlock(profileId: string): Promise<void> {
  const file = pathOf(profileId);
  const folder = path.dirname(file);
  const names = await fsPromises.readdir(folder).catch(() => [] as string[]);
  await Promise.all(names
    .filter(name => name === path.basename(file) || name.startsWith(`${path.basename(file)}.`))
    .map(name => fsPromises.rm(path.join(folder, name), { force: true })));
}
