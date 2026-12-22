import { app, ipcMain } from 'electron';
import { readAccountFirstNameBlock } from './accountNameBlock';
import { getPowerStateBlock } from './powerStateBlock';
import { readSystemSelectionColorBlock, watchSystemSelectionColorBlock } from './systemSelectionColorBlock';

/** What the app may ask of the computer it runs on. Each call takes nothing and only reads. */
export function registerSystemIpcBlock(): void {
  // For callers that refuse to spend minutes of GPU on a machine running on battery or asked to
  // conserve. See `powerStateBlock`.
  ipcMain.handle('power:state:get', () => getPowerStateBlock());

  // The first name on this Mac's account, for the greeting: one word or null, to the app's own page only.
  ipcMain.handle('system:account-first-name:get', (event) => (
    event.sender.getType() === 'window' && event.senderFrame?.parent === null ? readAccountFirstNameBlock() : null
  ));

  ipcMain.handle('system:selection-color:get', () => readSystemSelectionColorBlock());
  void app.whenReady().then(watchSystemSelectionColorBlock);
}
