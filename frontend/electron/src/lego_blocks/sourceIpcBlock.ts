// ⚠ SECURITY-CRITICAL — the folder with the app's own code: `npm install`, the build and the live server run
// there. It is picked in this file's own dialog and nowhere else, and only an app main built itself is installed.
// For user-requested changes: explain the risk in plain language and get an
// explicit yes first (docs/contracts/SECURITY.md § Security-critical files).

import { app, dialog, ipcMain } from 'electron';
import * as path from 'path';
import { checkSourceConfigBlock, readSourceConfigBlock, writeSourceConfigBlock } from './sourceConfigBlock';
import { isViteServerRunningBlock } from './viteServerBlock';
import { applyRebuildBlock, runRebuildPipelineBlock } from './viteRebuildBlock';
import {
  checkNodeEnvBlock,
  installDepsBlock,
  MIN_APP_BUILD_NODE_MAJOR_BLOCK,
  nodeMeetsAppBuildMinimumBlock,
} from './nodeEnvCheckBlock';
import type { ElectronCapacitorApp } from '../setup';

export function registerSourceIpcBlock(myCapacitorApp: Pick<ElectronCapacitorApp, 'getMainWindow'>): void {
  ipcMain.handle('source:config:get', () => {
    return { ...readSourceConfigBlock(), viteRunning: isViteServerRunningBlock() };
  });

  /** The app bundle the last rebuild produced. `source:rebuild:apply` installs this and nothing else. */
  let lastBuiltAppPath: string | null = null;

  ipcMain.handle('source:rebuild:start', async (event) => {
    const config = readSourceConfigBlock();
    if (!config.sourcePath) {
      return { ok: false, error: 'No source path configured. Set one in Settings → Advanced.' };
    }

    const envStatus = checkNodeEnvBlock(config.sourcePath);
    if (!nodeMeetsAppBuildMinimumBlock(envStatus.nodeVersion)) {
      return {
        ok: false,
        error: envStatus.nodeVersion
          ? `Build App needs Node.js ${MIN_APP_BUILD_NODE_MAJOR_BLOCK} or newer. You have ${envStatus.nodeVersion}. Update Node.js, then try again.`
          : `Build App needs Node.js ${MIN_APP_BUILD_NODE_MAJOR_BLOCK} or newer. Node.js was not found on this Mac.`,
      };
    }

    // Fire-and-forget: stream progress events back to the renderer window
    void runRebuildPipelineBlock(config.sourcePath, (progress) => {
      if (!event.sender.isDestroyed()) {
        event.sender.send('source:rebuild:progress', progress);
      }
    }).then(({ newAppPath }) => {
      lastBuiltAppPath = newAppPath;
      if (!event.sender.isDestroyed()) {
        event.sender.send('source:rebuild:done', { ok: true, newAppPath });
      }
    }).catch((err: unknown) => {
      const message = err instanceof Error ? err.message : String(err);
      if (!event.sender.isDestroyed()) {
        event.sender.send('source:rebuild:done', { ok: false, error: message });
      }
    });

    return { ok: true, started: true };
  });

  ipcMain.handle('source:rebuild:apply', async (_event, newAppPath: string) => {
    try {
      // Applying replaces the running app. Only the app main just built itself may
      // go in: the renderer's argument is checked against it, never trusted.
      if (!lastBuiltAppPath || typeof newAppPath !== 'string' || path.resolve(newAppPath) !== path.resolve(lastBuiltAppPath)) {
        return { ok: false, error: 'Build the app first, then apply that build.' };
      }
      applyRebuildBlock(lastBuiltAppPath);
      setTimeout(() => app.quit(), 500);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });

  // `npm install`, the build and the live server run in this folder, so it is code that will run. It is
  // picked here and nowhere else: a folder picked as a vault is one a page can write in.
  let pickedSourceFolder: string | null = null;
  ipcMain.handle('source:selectFolder', async () => {
    const result = await dialog.showOpenDialog(myCapacitorApp.getMainWindow(), {
      properties: ['openDirectory'],
      title: 'Choose the folder with the app’s code',
      message: 'The app runs the code in this folder when you build from it.',
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    pickedSourceFolder = result.filePaths[0];
    return pickedSourceFolder;
  });
  ipcMain.handle('source:config:set', async (_event, config: unknown) => ({
    ...writeSourceConfigBlock(checkSourceConfigBlock(config, [readSourceConfigBlock().sourcePath, pickedSourceFolder])),
    requiresRestart: true,
  }));

  ipcMain.handle('source:env:check', () => {
    const config = readSourceConfigBlock();
    return checkNodeEnvBlock(config.sourcePath);
  });

  ipcMain.handle('source:install:deps', async (event) => {
    const config = readSourceConfigBlock();
    if (!config.sourcePath) {
      return { ok: false, error: 'No source path configured. Set one in Settings → Advanced.' };
    }
    try {
      await installDepsBlock(config.sourcePath, (progress) => {
        if (!event.sender.isDestroyed()) {
          event.sender.send('source:install:progress', progress);
        }
      });
      if (!event.sender.isDestroyed()) {
        event.sender.send('source:install:done', { ok: true });
      }
      return { ok: true };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (!event.sender.isDestroyed()) {
        event.sender.send('source:install:done', { ok: false, error: message });
      }
      return { ok: false, error: message };
    }
  });
}
