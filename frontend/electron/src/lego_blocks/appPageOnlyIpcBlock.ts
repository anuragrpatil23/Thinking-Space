// ⚠ SECURITY-CRITICAL — who may use the bridge at all. Every handler main registers answers
// only the app's own page, as the top page of its window. Should a window that carries the
// preload ever show another site (a navigation, a popup), that site gets a refusal from every
// channel instead of the vault. Contract: docs/contracts/SECURITY.md, "Only the app's own page".
import type { IpcMain, IpcMainEvent, IpcMainInvokeEvent } from 'electron';

export interface AppPageBlock { scheme: string; liveSourceUrl: string | null }

/** True for the app's own document: its scheme (never a served vault page), or the live source server. */
export function isAppPageUrlBlock(url: string, app: AppPageBlock): boolean {
  try {
    const page = new URL(url);
    if (page.protocol === `${app.scheme}:`) return !page.hostname.startsWith('page-');
    return app.liveSourceUrl !== null && page.origin === new URL(app.liveSourceUrl).origin;
  } catch {
    return false;
  }
}

/** Puts the check in front of every handler registered from now on. Call before the first one. */
export function guardIpcForAppPageBlock(ipc: Pick<IpcMain, 'handle' | 'on' | 'once' | 'removeListener'>, app: () => AppPageBlock): void {
  const isFromApp = (event: IpcMainEvent | IpcMainInvokeEvent): boolean => {
    let url = '';
    try {
      const frame = event.senderFrame;
      if (frame && frame.parent !== null) return false;
      url = frame?.url ?? '';
    } catch { /* the frame went away while it was asked */ }
    // No frame: the page is on its way out (its last save on quit). The window's address decides then.
    return isAppPageUrlBlock(url || event.sender.getURL(), app());
  };
  const handle = ipc.handle.bind(ipc);
  const on = ipc.on.bind(ipc);
  ipc.handle = (channel, listener) => handle(channel, (event, ...args) => {
    if (!isFromApp(event)) throw new Error('Only the app itself can ask for this.');
    return listener(event, ...args);
  });
  type Listener = Parameters<IpcMain['on']>[1];
  // `listener` is where Node looks for the one that was given, so `removeListener` still finds it
  const guarded = (listener: Listener, before?: () => void): Listener => Object.assign((event: IpcMainEvent, ...args: unknown[]) => {
    if (isFromApp(event)) { before?.(); listener(event, ...args); }
    else event.returnValue = null; // a page waiting on sendSync is let go
  }, { listener });
  ipc.on = (channel, listener) => on(channel, guarded(listener));
  ipc.once = (channel, listener) => {
    const run = guarded(listener, () => { ipc.removeListener(channel, run); });
    return on(channel, run);
  };
}
