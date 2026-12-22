// ⚠ SECURITY-CRITICAL — the one door from a page to an engine (enginesBlock.ts). Only the
// app's own window may knock, only an engine the build put in the app answers, and the
// question to the person is the app's own dialog. For user-requested changes: explain the
// risk in plain language and get an explicit yes first (docs/contracts/SECURITY.md).
import { app, BrowserWindow, dialog, ipcMain, type IpcMainEvent, type IpcMainInvokeEvent } from 'electron';
import * as fs from 'fs';
import * as path from 'path';
import { createEnginesBlock, parseEngineIndexBlock } from './enginesBlock';
import { createEngineToolsBlock } from './engineToolsBlock';

/** Written by scripts/bundle-engines.mjs, inside the app. */
const ENGINES_DIR = path.join(__dirname, '..', '..', 'engines');

const readText = (file: string): string | null => {
  try { return fs.readFileSync(file, 'utf-8'); } catch { return null; }
};

function readAgreed(file: string): Record<string, string> {
  try {
    const kept = JSON.parse(readText(file) ?? '{}') as Record<string, unknown>;
    return Object.fromEntries(Object.entries(kept).filter((row): row is [string, string] => typeof row[1] === 'string'));
  } catch { return {}; }
}

export function registerEnginesIpcBlock(services: Parameters<typeof createEngineToolsBlock>[1] & { isAppWindow: (window: BrowserWindow) => boolean }): void {
  const agreedFile = path.join(app.getPath('userData'), 'engines.json');
  const engines = createEnginesBlock({
    entries: parseEngineIndexBlock(readText(path.join(ENGINES_DIR, 'engines.json'))),
    // The id came from the index and has a checked shape, so this cannot leave the folder
    load: id => require(path.join(ENGINES_DIR, `${id}.cjs`)),
    tools: entry => createEngineToolsBlock(entry, services),
    agreed: readAgreed(agreedFile),
    keepAgreed: (agreed) => {
      fs.writeFileSync(`${agreedFile}.tmp`, JSON.stringify(agreed, null, 2), { mode: 0o600 });
      fs.renameSync(`${agreedFile}.tmp`, agreedFile);
    },
    ask: async (entry) => {
      const { response } = await dialog.showMessageBox({
        type: 'question',
        message: `Let “${entry.label}” do more on this computer?`,
        detail: `${entry.does}\n\nThis runs code that is part of your ${entry.label} tab, with the same access to this computer as Thinking Space: your files, your programs and the internet. The app cannot limit it. Say yes only if you trust whoever wrote the tab.\n\nWithout it the rest of the tab still works.`,
        buttons: ['Not Now', 'Allow'],
        defaultId: 0,
        cancelId: 0,
      });
      return response === 1;
    },
  });

  const fromAppWindow = (event: IpcMainEvent | IpcMainInvokeEvent): boolean => {
    const window = BrowserWindow.fromWebContents(event.sender);
    return Boolean(window && services.isAppWindow(window) && event.senderFrame?.parent === null);
  };
  const guard = (event: IpcMainInvokeEvent) => { if (!fromAppWindow(event)) throw new Error('Only the app window can use an engine.'); };

  ipcMain.on('engine:listSync', (event) => { event.returnValue = fromAppWindow(event) ? engines.list() : []; });
  ipcMain.handle('engine:turnOn', async (event, id: unknown) => { guard(event); await engines.turnOn(id); return engines.list(); });
  ipcMain.handle('engine:turnOff', async (event, id: unknown) => { guard(event); engines.turnOff(id); return engines.list(); });
  ipcMain.handle('engine:call', async (event, id: unknown, name: unknown, payload: unknown) => { guard(event); return engines.call(id, name, payload); });
}
