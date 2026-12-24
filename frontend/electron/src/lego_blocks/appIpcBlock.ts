// ⚠ SECURITY-CRITICAL — the app itself: its version, the debug panel's numbers, and a restart that clears the
// GPU cache. No handler here takes an argument.
// For user-requested changes: explain the risk in plain language and get an
// explicit yes first (docs/contracts/SECURITY.md § Security-critical files).

import { app, ipcMain } from 'electron';
import * as fs from 'fs';
import * as fsPromises from 'fs/promises';
import * as path from 'path';
import { readDebugPerformanceSnapshotBlock } from './debugMetricsBlock';

export function registerAppIpcBlock(): void {
  // -- App version (Settings -> About) --
  // Sync: the preload needs the value before it exposes the bridge.
  ipcMain.on('app:version:getSync', (event) => {
    event.returnValue = app.getVersion();
  });

  ipcMain.handle('debug:performance:get', async () => {
    return readDebugPerformanceSnapshotBlock();
  });

  // Clearing GPU cache requires deleting userData/GPUCache while it's not in use
  // by the GPU process, so we set a flag and relaunch — the next startup deletes
  // the directory before any windows open.
  ipcMain.handle('app:clear-gpu-cache', async () => {
    const flagPath = path.join(app.getPath('userData'), 'state', 'clear-gpu-cache.flag');
    await fsPromises.mkdir(path.dirname(flagPath), { recursive: true });
    await fsPromises.writeFile(flagPath, new Date().toISOString(), 'utf-8');
    app.relaunch();
    app.quit();
  });
}

/** If a previous session requested a GPU-cache clear, delete the GPU cache dir before any window
 *  opens (the GPU process holds the dir open while the app is running, so it has to happen at the
 *  next cold start). */
export async function clearGpuCacheIfAskedBlock(): Promise<void> {
  try {
    const gpuFlagPath = path.join(app.getPath('userData'), 'state', 'clear-gpu-cache.flag');
    if (fs.existsSync(gpuFlagPath)) {
      const gpuCacheDir = path.join(app.getPath('userData'), 'GPUCache');
      await fsPromises.rm(gpuCacheDir, { recursive: true, force: true });
      await fsPromises.unlink(gpuFlagPath);
    }
  } catch (err) {
    console.warn('[gpu-cache] cleanup failed:', err);
  }
}
