// Did the page in the reader's in-app browser turn out to be a "verify you are
// human" check instead of the article? The site says so itself: Cloudflare marks
// such an answer with the header `cf-mitigated: challenge`. This block reads that
// header off the reader's own pages and tells the window, which then shows the
// story's text instead of a check that never finishes.
//
// It only looks. `onResponseStarted` cannot change a request or its answer, and
// nothing here helps a page past a check: no header, cookie or click is touched.
// (`onHeadersReceived` is taken by the ad blocker, and Electron keeps one
// listener per event.)

import { app, ipcMain, session as electronSession, webContents, type Session } from 'electron';
import { READER_PARTITION_PREFIX } from './readerAdblockBlock';
import { pageAnswerBlock, type PageAnswerBlock } from './pageAnswerBlock';

const watched = new WeakSet<Session>();
/** The last answer each reader page got for its own address, by page id. */
const answers = new Map<number, PageAnswerBlock>();

function watchPartitionBlock(partition: string): void {
  if (!partition.startsWith(READER_PARTITION_PREFIX)) return;
  const target = electronSession.fromPartition(partition);
  if (watched.has(target)) return;
  watched.add(target);
  target.webRequest.onResponseStarted({ urls: ['http://*/*', 'https://*/*'], types: ['mainFrame'] }, (details) => {
    if (details.webContentsId === undefined) return;
    answers.set(details.webContentsId, pageAnswerBlock(details.statusCode, details.responseHeaders));
  });
}

/** Call once at startup. */
export function installReaderSiteCheckBlock(): void {
  app.on('web-contents-created', (_event, contents) => {
    const id = contents.id;
    contents.once('destroyed', () => { answers.delete(id); });
    contents.on('will-attach-webview', (_attachEvent, _webPreferences, params) => {
      if (typeof params.partition === 'string') watchPartitionBlock(params.partition);
    });
  });
  // Takes a page id and answers with one word, and only to the window that holds the page
  ipcMain.handle('webview:pageAnswer', (event, guestId: unknown): PageAnswerBlock | null => {
    if (typeof guestId !== 'number' || !Number.isInteger(guestId)) return null;
    const guest = webContents.fromId(guestId);
    if (!guest || guest.getType() !== 'webview' || guest.hostWebContents !== event.sender) return null;
    return answers.get(guestId) ?? null;
  });
}
