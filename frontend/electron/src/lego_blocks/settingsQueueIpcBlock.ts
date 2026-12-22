// ⚠ SECURITY-CRITICAL: how a setting changed by an agent on this Mac reaches the page.
// One way only: a page is handed changes and says when it has them. It cannot add one,
// name another profile, or see a file. For user-requested changes: explain the risk in
// plain language and get an explicit yes first (docs/contracts/SECURITY.md).

import { BrowserWindow, ipcMain, type IpcMainEvent, type IpcMainInvokeEvent, type WebContents } from 'electron';
import * as fs from 'fs';
import * as path from 'path';
import { createSettingsQueueBlock, type SettingsQueueBlock, type WaitingSettingBlock } from './settingsQueueCoreBlock';

export interface SettingsQueueServicesBlock {
  isAppWindow: (window: BrowserWindow) => boolean;
  profileIdOf: (contents: WebContents) => string;
  /** A settings file on this Mac was changed: forget what main remembers of them. */
  onFilesChanged: () => void;
}

export function registerSettingsQueueIpcBlock(services: SettingsQueueServicesBlock, queue: SettingsQueueBlock = createSettingsQueueBlock()): void {
  const fromAppWindow = (event: IpcMainEvent | IpcMainInvokeEvent): boolean => {
    const window = BrowserWindow.fromWebContents(event.sender);
    return Boolean(window && services.isAppWindow(window) && event.senderFrame?.parent === null);
  };
  const profileOf = (event: IpcMainInvokeEvent): string => {
    if (!fromAppWindow(event)) throw new Error('Only the app window has settings.');
    return services.profileIdOf(event.sender);
  };
  /** What a page is given; what may not be kept is set aside with the reason. */
  const take = (profile: string): WaitingSettingBlock[] => {
    const { changes, bad } = queue.waiting(profile);
    for (const { id, name, why } of bad) void queue.refuse(profile, id, name, why).catch(error => console.warn('[settings] a change could not be set aside', error));
    return changes;
  };

  // Synchronous: a page sets what waited for it before it draws anything.
  ipcMain.on('settingsQueue:waitingSync', (event) => {
    try { event.returnValue = fromAppWindow(event) ? take(services.profileIdOf(event.sender)) : []; } catch { event.returnValue = []; }
  });
  ipcMain.handle('settingsQueue:done', async (event, id: unknown, problem: unknown) => {
    const profile = profileOf(event);
    const change = queue.waiting(profile).changes.find(waiting => waiting.id === id);
    if (!change) return; // another window of the profile was first
    if (typeof problem === 'string' && problem) { await queue.refuse(profile, change.id, change.name, problem); return; }
    // The page's storage reaches the disk some seconds later by itself; the change is only let go once it was told to.
    event.sender.session.flushStorageData();
    await queue.done(profile, change.id);
  });
  ipcMain.handle('settingsQueue:now', async (event, given: unknown) => queue.saveNow(profileOf(event), given));

  const offer = (): void => {
    services.onFilesChanged();
    for (const window of BrowserWindow.getAllWindows()) {
      if (window.isDestroyed() || !services.isAppWindow(window)) continue;
      const changes = take(services.profileIdOf(window.webContents));
      if (changes.length > 0) window.webContents.send('settingsQueue:changes', changes);
    }
  };
  // The system says when a file appears; nothing is polled. Several at once are offered together.
  let soon: NodeJS.Timeout | null = null;
  try {
    fs.mkdirSync(queue.root, { recursive: true, mode: 0o700 });
    fs.watch(queue.root, { recursive: true, persistent: false }, (_kind, file) => {
      if (file && path.basename(path.dirname(String(file))) !== 'changes') return;
      if (soon) clearTimeout(soon);
      soon = setTimeout(() => { soon = null; offer(); }, 60);
    });
  } catch (error) {
    console.warn('[settings] changes made outside the app are taken at the next start only', error);
  }
}
