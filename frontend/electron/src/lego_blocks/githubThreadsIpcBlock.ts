// The doors from a page to the person's own `threads` repository, and no
// others. Everything passed in is checked in githubThreadsBlock.ts.

import { ipcMain, net } from 'electron';
import { createGithubThreadsBlock } from './githubThreadsBlock';
import { githubThreadsCopyStoreBlock } from './githubThreadsCopyBlock';

export function registerGithubThreadsIpcBlock(token: () => Promise<string | null>) {
  const threads = createGithubThreadsBlock({
    fetch: (url, init) => net.fetch(url, init) as unknown as Promise<Response>,
    token,
    copy: githubThreadsCopyStoreBlock,
  });
  ipcMain.handle('githubThreads:known', async () => threads.known());
  ipcMain.handle('githubThreads:look', async (_event, has: unknown, isWhole: unknown) => threads.look(has, isWhole));
  ipcMain.handle('githubThreads:comment', async (_event, number: unknown, body: unknown) => threads.comment(number, body));
  ipcMain.handle('githubThreads:open', async (_event, parent: unknown, title: unknown, body: unknown) => threads.open(parent, title, body));
  ipcMain.handle('githubThreads:move', async (_event, number: unknown, to: unknown) => threads.move(number, to));
  ipcMain.handle('githubThreads:close', async (_event, number: unknown) => threads.close(number));
  ipcMain.handle('githubThreads:removeLabel', async (_event, number: unknown, label: unknown) => threads.removeLabel(number, label));
  return threads;
}
