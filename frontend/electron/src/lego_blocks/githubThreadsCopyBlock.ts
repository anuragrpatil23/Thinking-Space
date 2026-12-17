// ⚠ SECURITY-CRITICAL: the copy of the person's private conversations kept on
// this computer, so the Threads tab has something to show at once.
//
// Encrypted with safeStorage, in the app's own data folder, readable by this
// user only, never in the vault and never synced. Without encryption nothing is
// kept. It is a copy: losing it costs a slower start. githubThreadsBlock.ts
// decides when it is used and when it is dropped. The path is fixed here; no
// caller names one. See docs/contracts/SECURITY.md.

import { app, safeStorage } from 'electron';
import * as fsPromises from 'fs/promises';
import * as path from 'path';
import type { GithubThreadsCopyBlock, GithubThreadsCopyStoreBlock } from './githubThreadsBlock';

const copyPath = () => path.join(app.getPath('userData'), 'secure-storage', 'github-threads-copy.v1.bin');

/** Writes and drops happen one after the other, so a drop is never undone by a write that began before it. */
let last: Promise<unknown> = Promise.resolve();
function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const mine = last.then(work);
  last = mine.catch(() => undefined);
  return mine;
}

export const githubThreadsCopyStoreBlock: GithubThreadsCopyStoreBlock = {
  async read() {
    if (!safeStorage.isEncryptionAvailable()) return null;
    const copy = JSON.parse(safeStorage.decryptString(await fsPromises.readFile(copyPath()))) as GithubThreadsCopyBlock;
    return typeof copy?.account === 'string' && typeof copy.since === 'string' && Array.isArray(copy.issues) ? copy : null;
  },
  write: copy => inTurn(async () => {
    if (!safeStorage.isEncryptionAvailable()) return;
    const temp = `${copyPath()}.${process.pid}.tmp`;
    await fsPromises.mkdir(path.dirname(copyPath()), { recursive: true });
    await fsPromises.writeFile(temp, safeStorage.encryptString(JSON.stringify(copy)), { mode: 0o600 });
    await fsPromises.rename(temp, copyPath());
  }),
  drop: () => inTurn(() => fsPromises.rm(copyPath(), { force: true })),
};
