import { app, BrowserWindow, ipcMain, type IpcMainInvokeEvent } from 'electron';
import { execFile } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { readAccountFirstNameBlock } from './accountNameBlock';
import { resolveChildCwdBlock } from './childProcessCwdBlock';
import { lidAwakeBlock } from './lidAwakeBlock';
import { readLocalModelControlBlock, writeLocalModelControlBlock } from './localModelControlCoreBlock';
import { getPowerStateBlock } from './powerStateBlock';
import { shipReadyBlock } from './shipReadyBlock';
import { readSystemSelectionColorBlock, watchSystemSelectionColorBlock } from './systemSelectionColorBlock';

/** The app's own page, and nothing shown inside it. */
const isAppPage = (event: IpcMainInvokeEvent) => event.sender.getType() === 'window' && event.senderFrame?.parent === null;

/** What the app may ask of the computer it runs on. Each call takes nothing and only reads, but for the ones that say so. */
export function registerSystemIpcBlock(): void {
  // For callers that refuse to spend minutes of GPU on a machine running on battery or asked to
  // conserve. See `powerStateBlock`.
  ipcMain.handle('power:state:get', () => getPowerStateBlock());

  // The first name on this Mac's account, for the greeting: one word or null, to the app's own page only.
  ipcMain.handle('system:account-first-name:get', (event) => (isAppPage(event) ? readAccountFirstNameBlock() : null));

  // Whether the model on this computer runs, and whether it gives way: the only thing written here, two values and no more.
  ipcMain.handle('localModelControl:read', () => readLocalModelControlBlock());
  ipcMain.handle('localModelControl:save', (event, next: unknown) => {
    if (!isAppPage(event)) throw new Error('Only the app itself can change this.');
    return writeLocalModelControlBlock(next);
  });

  ipcMain.handle('system:selection-color:get', () => readSystemSelectionColorBlock());
  void app.whenReady().then(watchSystemSelectionColorBlock);
  registerShipReadyBlock();
  registerLidAwakeBlock();
}

/** "Keep working with the lid closed": how it stands, and on or off, for which macOS itself asks the password. */
function registerLidAwakeBlock(): void {
  const lid = lidAwakeBlock({ platform: process.platform, program: process.execPath, isInstalled: app.isPackaged, run: execFile, cwd: resolveChildCwdBlock });
  ipcMain.handle('lidAwake:read', () => lid.read());
  ipcMain.handle('lidAwake:set', (event, on: unknown) => (isAppPage(event) && typeof on === 'boolean' ? lid.set(on) : 'failed'));
}

/** A newer version lies ready: yes or no, and the person's Restart, which writes one request without a word from the page. */
function registerShipReadyBlock(): void {
  // Only the app that is built here: not a release, and not the hidden one of the tests, whose Restart would be this one's.
  const isLocalBuild = app.isPackaged && fs.existsSync(path.join(process.resourcesPath, 'local-build'));
  const ship = isLocalBuild ? shipReadyBlock(path.join(os.homedir(), '.thinking-space', 'ship-tool')) : null;
  ipcMain.handle('app:update-ready:get', () => ship?.isReady() ?? false);
  ipcMain.handle('app:update-ready:restart', (event) => (isAppPage(event) ? ship?.askRestart() ?? false : false));
  void app.whenReady().then(() => ship?.watch((isReady) => {
    for (const win of BrowserWindow.getAllWindows()) {
      if (!win.isDestroyed()) win.webContents.send('app:update-ready:changed', isReady);
    }
  }));
}
