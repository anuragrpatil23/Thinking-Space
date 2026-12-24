// ⚠ SECURITY-CRITICAL — the one way a secret is kept in a file on this computer:
// userData/secure-storage/<name>, encrypted by safeStorage, readable by this user only
// (0600), written whole or not at all. Never log a value, and never put the system's own
// error in a message: it can quote what it could not read. For user-requested changes:
// explain the risk in plain language and get an explicit yes first (docs/contracts/SECURITY.md).
//
// The rule that keeps a store from wiping itself: only a file that is certainly not there
// is empty. One that cannot be read is an error, and nothing is written over it. One that
// cannot be unlocked is an error too; saving again moves it aside, kept, and starts a new one.

import { app, safeStorage } from 'electron';
import * as fsPromises from 'fs/promises';
import * as path from 'path';
import { atomicWriteFileBlock } from './atomicWriteBlock';

export interface EncryptedStoreBlock<T> {
  available(): boolean;
  /** What is kept, or null when there is no file. Throws, in words for the person, on anything else. */
  read(): Promise<T | null>;
  write(value: T): Promise<void>;
  /** Changes what is kept, one change after another, so two at once keep both. `next` gives null for nothing to change. */
  change(next: (now: T | null) => T | null): Promise<void>;
  /** Moves a file that cannot be unlocked out of the way, kept. Throws on one that only could not be read just now. */
  setAside(): Promise<void>;
  clear(): Promise<void>;
}

/** The file is there and this computer's key does not open it. */
class LockedStoreError extends Error {}

const isMissing = (error: unknown) => (error as NodeJS.ErrnoException | null)?.code === 'ENOENT';

/** The changes to one file, one after another. */
const turns = new Map<string, Promise<unknown>>();

/** `what`: what is kept, as the person would say it, in the plural: "saved AI keys". */
export function createEncryptedStoreBlock<T>(fileName: string, what: string): EncryptedStoreBlock<T> {
  // Asked for each time: the app's folder is not known when this is put together
  const file = () => path.join(app.getPath('userData'), 'secure-storage', fileName);
  const inTurn = <R>(work: () => Promise<R>): Promise<R> => {
    const mine = (turns.get(fileName) ?? Promise.resolve()).then(work);
    turns.set(fileName, mine.catch(() => undefined));
    return mine;
  };
  const again = () => new Error(`The ${what} could not be read just now. Nothing was changed. Try again.`);

  function assertEncryption(): void {
    if (!safeStorage.isEncryptionAvailable()) throw new Error(`Secure storage (the Keychain, on a Mac) is not available to the app, so the ${what} cannot be read or changed. Unlock it, then try again.`);
  }

  async function read(): Promise<T | null> {
    assertEncryption();
    let raw: string;
    try {
      raw = await fsPromises.readFile(file(), 'utf-8');
    } catch (error) {
      if (isMissing(error)) return null;
      throw again();
    }
    try {
      const envelope = JSON.parse(raw) as { version?: unknown; ciphertextBase64?: unknown };
      if (envelope.version !== 1 || typeof envelope.ciphertextBase64 !== 'string') throw new Error('format');
      return JSON.parse(safeStorage.decryptString(Buffer.from(envelope.ciphertextBase64, 'base64'))) as T;
    } catch {
      throw new LockedStoreError(`The ${what} could not be unlocked. Open the app again and allow it to use the Keychain. If that does not help, enter them again: the old file is kept.`);
    }
  }

  /** What is there, for a write over it; `locked` when it cannot be unlocked. One that cannot be read stops the write. */
  async function look(): Promise<{ now: T | null; locked: LockedStoreError | null }> {
    try {
      return { now: await read(), locked: null };
    } catch (error) {
      if (error instanceof LockedStoreError) return { now: null, locked: error };
      throw error;
    }
  }
  const moveAside = () => fsPromises.rename(file(), `${file()}.unreadable-${Date.now()}`);

  async function put(value: T): Promise<void> {
    const ciphertextBase64 = safeStorage.encryptString(JSON.stringify(value)).toString('base64');
    await atomicWriteFileBlock(file(), JSON.stringify({ version: 1, ciphertextBase64 }), 'utf-8', 0o600);
  }

  return {
    available: () => safeStorage.isEncryptionAvailable(),
    read,
    write: value => inTurn(async () => {
      if ((await look()).locked) await moveAside();
      await put(value);
    }),
    change: next => inTurn(async () => {
      const { now, locked } = await look();
      const value = next(now);
      // Taking one out of a file that cannot be unlocked: there is no telling whether it is in there
      if (value === null && locked) throw locked;
      if (locked) await moveAside();
      if (value !== null) await put(value);
    }),
    setAside: () => inTurn(async () => {
      const { now, locked } = await look();
      if (locked) await moveAside();
      else if (now !== null) throw again();
    }),
    clear: () => inTurn(() => fsPromises.rm(file(), { force: true })),
  };
}
