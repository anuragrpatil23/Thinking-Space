// ⚠ SECURITY-CRITICAL — listens once to each window for "my text is saved" when the app quits, and takes
// nothing from the answer. For user-requested changes: explain the risk in plain language and get an
// explicit yes first (docs/contracts/SECURITY.md § Security-critical files).

import { app, BrowserWindow, ipcMain } from 'electron';
import { stopAllVaultWatcherBlocks } from './vaultWatcherBlock';

/** Bounded wait for renderers to journal unsaved text on quit. Long enough for
 *  a vault write, short enough that quitting never feels stuck. */
const FLUSH_BEFORE_QUIT_TIMEOUT_MS = 400;

// Give the renderer a chance to put unsaved text somewhere durable before the
// process goes away. See docs/contracts/DURABILITY.md.
//
// This exists for the *app update* path in particular: the auto-updater quits
// the app, and renderer `beforeunload` / `pagehide` are not reliable across
// every quit route. The window is bounded and short — a quit that hangs is its
// own kind of bug — and the renderer's hot journal tier is synchronous, so the
// wait is only ever paying for the durable (vault) write.
export function flushBeforeQuitBlock(): void {
  let flushedBeforeQuitBlock = false;

  app.on('before-quit', (event) => {
    stopAllVaultWatcherBlocks();

    if (flushedBeforeQuitBlock) return;
    const windows = BrowserWindow.getAllWindows().filter((win) => !win.isDestroyed());
    if (windows.length === 0) return;

    flushedBeforeQuitBlock = true;
    event.preventDefault();

    const acks = windows.map((win) => new Promise<void>((resolve) => {
      const channel = `app:flush-before-quit:ack:${win.id}`;
      const done = () => { ipcMain.removeListener(channel, done); resolve(); };
      ipcMain.once(channel, done);
      try {
        win.webContents.send('app:flush-before-quit', { ackChannel: channel });
      } catch {
        resolve();
      }
    }));

    const deadline = new Promise<void>((resolve) => {
      setTimeout(resolve, FLUSH_BEFORE_QUIT_TIMEOUT_MS);
    });

    // Whichever comes first. A renderer that is wedged must not be able to stop
    // the user quitting.
    void Promise.race([Promise.all(acks).then(() => undefined), deadline])
      .then(() => { app.quit(); });
  });
}
