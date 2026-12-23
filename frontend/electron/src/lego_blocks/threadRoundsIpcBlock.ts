// The doors from a page to the rounds kept on this Mac (threadRoundsStoreBlock.ts),
// and no others: a page can read them, never write one.

import { ipcMain, shell } from 'electron';
import * as os from 'os';
import { createThreadRoundsStoreBlock, threadRoundsFolderBlock, ThreadRoundProblemBlock } from './threadRoundsStoreBlock';

type Answer<T> = { ok: true; value: T } | { ok: false; message: string };

export function registerThreadRoundsIpcBlock(): void {
  const store = createThreadRoundsStoreBlock(threadRoundsFolderBlock(os.homedir()));
  const answer = async <T>(work: () => Promise<T>): Promise<Answer<T>> => {
    try { return { ok: true, value: await work() }; } catch (error) {
      return { ok: false, message: error instanceof ThreadRoundProblemBlock ? error.message : 'That could not be read.' };
    }
  };
  ipcMain.handle('threadRounds:list', (_event, topic: unknown) => answer(() => store.list(topic)));
  ipcMain.handle('threadRounds:latest', () => answer(() => store.latest()));
  ipcMain.handle('threadRounds:picture', (_event, topic: unknown, id: unknown, index: unknown) => answer(() => store.picture(topic, id, index)));
  // In the browser, never in the app: a page can hold script.
  ipcMain.handle('threadRounds:openPage', (_event, topic: unknown, id: unknown, index: unknown) => answer(async () => {
    const problem = await shell.openPath(await store.page(topic, id, index));
    if (problem) throw new ThreadRoundProblemBlock('The browser did not open it.');
  }));
}
