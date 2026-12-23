import { app, ipcMain, type IpcMainInvokeEvent } from 'electron';
import { readAccountFirstNameBlock } from './accountNameBlock';
import { readLocalModelControlBlock, writeLocalModelControlBlock } from './localModelControlCoreBlock';
import { getPowerStateBlock } from './powerStateBlock';
import { readSystemSelectionColorBlock, watchSystemSelectionColorBlock } from './systemSelectionColorBlock';

/** The app's own page, and nothing shown inside it. */
const isAppPage = (event: IpcMainInvokeEvent) => event.sender.getType() === 'window' && event.senderFrame?.parent === null;

/** What the app may ask of the computer it runs on. Each call takes nothing and only reads, but for the one that says so. */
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
}
