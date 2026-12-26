// ⚠ SECURITY-CRITICAL — the door from the page to thisMacBlock.ts: six switches by name, on or off, and a folder that
// only the Mac's own window can pick.
// For user-requested changes: explain the risk in plain language and get an
// explicit yes first (docs/contracts/SECURITY.md § Security-critical files).

import { app, BrowserWindow, dialog, ipcMain, type IpcMainInvokeEvent } from 'electron';
import { execFile } from 'child_process';
import * as os from 'os';
import * as path from 'path';
import { resolveChildCwdBlock } from './childProcessCwdBlock';
import { bootoutPlistBlock, bootstrapByLabelBlock } from './launchctlBlock';
import { provisionSchedulerBlock } from './schedulerProvisionBlock';
import { listSchedulesBlock } from './scheduleStorageBlock';
import { THIS_MAC_SWITCHES_BLOCK, thisMacBlock, type ThisMacSwitchBlock } from './thisMacBlock';

/** The app's own page, and nothing shown inside it. */
const isAppPage = (event: IpcMainInvokeEvent) => event.sender.getType() === 'window' && event.senderFrame?.parent === null;

const thisMac = () => thisMacBlock({
  platform: process.platform,
  isInstalled: app.isPackaged,
  home: os.homedir(),
  program: process.execPath,
  resources: process.resourcesPath,
  uid: process.getuid?.() ?? 501,
  run: (program, args) => new Promise((resolve, reject) => {
    execFile(program, args, { cwd: resolveChildCwdBlock(), timeout: 20_000, maxBuffer: 4 * 1024 * 1024 }, (error, stdout, stderr) => { if (error) reject(new Error(stderr.trim() || error.message)); else resolve(stdout); });
  }),
  load: bootstrapByLabelBlock,
  unload: bootoutPlistBlock,
  provision: provisionSchedulerBlock,
  schedules: () => listSchedulesBlock().filter(({ managedBy }) => managedBy === 'thinking-space'),
});

/** What is on runs as this version of the app has it. */
export const refreshThisMacBlock = (): Promise<void> => thisMac().refresh();

export function registerThisMacIpcBlock(): void {
  const ask = (event: IpcMainInvokeEvent) => {
    if (!isAppPage(event)) throw new Error('Only the app itself can do this.');
    return thisMac();
  };
  ipcMain.handle('thisMac:read', event => ask(event).read());
  ipcMain.handle('thisMac:set', async (event, what: unknown, on: unknown) => {
    const mac = ask(event);
    if (!THIS_MAC_SWITCHES_BLOCK.includes(what as ThisMacSwitchBlock) || typeof on !== 'boolean') throw new Error('There is no such switch.');
    await mac.set(what as ThisMacSwitchBlock, on);
  });
  ipcMain.handle('thisMac:renew-now', event => ask(event).renewNow());
  ipcMain.handle('thisMac:unlink-model', event => ask(event).link(null));
  ipcMain.handle('thisMac:link-model', async (event) => {
    const mac = ask(event);
    const window = BrowserWindow.fromWebContents(event.sender);
    if (!window) return false;
    const picked = await dialog.showOpenDialog(window, { title: 'The folder of the local model', buttonLabel: 'Link', properties: ['openDirectory'] });
    const folder = picked.filePaths[0];
    if (picked.canceled || !folder) return false;
    const jobs = await mac.jobsIn(folder);
    if (jobs.length !== 1) {
      await dialog.showMessageBox(window, {
        type: 'info', message: jobs.length === 0 ? `Nothing in “${path.basename(folder)}” runs by itself on this Mac` : `More than one thing in “${path.basename(folder)}” runs by itself`,
        detail: jobs.length === 0 ? 'Thinking Space switches a model that already starts by itself. Set that up first, as its own instructions say, then link the folder again.' : `Thinking Space can switch one:\n${jobs.map(({ label }) => label).join('\n')}`,
      });
      return false;
    }
    const [{ label, words }] = jobs;
    const { response } = await dialog.showMessageBox(window, {
      type: 'question', buttons: ['Link', 'Cancel'], defaultId: 1, cancelId: 1,
      message: `Let Thinking Space switch “${label}” on and off?`,
      detail: `It is on this Mac already and runs:\n${words.slice(0, 600)}\n\nThinking Space changes nothing in it. When the memory is nearly full, it may stop it for a while.`,
    });
    if (response !== 0) return false;
    await mac.link({ folder, label });
    return true;
  });
}
