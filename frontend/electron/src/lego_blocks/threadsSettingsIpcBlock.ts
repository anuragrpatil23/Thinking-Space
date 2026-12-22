// Settings ▸ Projects ▸ Conversations on GitHub: reading and saving the choices
// in threadsSettingsCoreBlock.ts. A page can ask for a change; one that opens
// something up is made only after the person says yes here, in main.

import { BrowserWindow, dialog, ipcMain } from 'electron';
import { checkThreadsSettingsBlock, readThreadsSettingsBlock, threadsSettingsOpeningsBlock, writeThreadsSettingsBlock } from './threadsSettingsCoreBlock';

export function registerThreadsSettingsIpcBlock(onChange: () => Promise<void>): void {
  ipcMain.handle('threadsSettings:read', async () => readThreadsSettingsBlock());
  ipcMain.handle('threadsSettings:save', async (event, value: unknown) => {
    const from = readThreadsSettingsBlock();
    const to = checkThreadsSettingsBlock(value);
    const openings = threadsSettingsOpeningsBlock(from, to);
    if (openings.length > 0) {
      const owner = BrowserWindow.fromWebContents(event.sender);
      const options = {
        type: 'question' as const,
        buttons: ['Change', 'Cancel'],
        defaultId: 1,
        cancelId: 1,
        message: 'Change where conversations are kept on GitHub?',
        detail: openings.join('\n\n'),
      };
      const { response } = owner ? await dialog.showMessageBox(owner, options) : await dialog.showMessageBox(options);
      if (response !== 0) return from;
    }
    writeThreadsSettingsBlock(to);
    if (to.repo !== from.repo) await onChange();
    return to;
  });
}
