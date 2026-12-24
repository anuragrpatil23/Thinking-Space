// ⚠ SECURITY-CRITICAL — markdown files outside every vault. Only a file macOS handed over is served, by its
// exact path: no handler grants one, and there is none for a folder or another kind of file.
// For user-requested changes: explain the risk in plain language and get an
// explicit yes first (docs/contracts/SECURITY.md § Security-critical files).

import { ipcMain } from 'electron';
import * as fsPromises from 'fs/promises';
import { atomicWriteFileBlock } from './atomicWriteBlock';
import type { ElectronCapacitorApp } from '../setup';

export function registerExternalFilesIpcBlock(myCapacitorApp: Pick<ElectronCapacitorApp, 'externalFileGrants'>): void {
  // -- External markdown files (macOS `open-file` outside every vault) --
  // Serve only the exact files main granted when macOS handed them over; the
  // renderer can never name a new one. See docs/contracts/SECURITY.md.
  ipcMain.handle('externalFile:read', async (_event, filePath: unknown) => {
    const full = myCapacitorApp.externalFileGrants.assertGranted(filePath);
    return fsPromises.readFile(full, 'utf-8');
  });

  ipcMain.handle('externalFile:write', async (_event, filePath: unknown, data: string) => {
    const full = myCapacitorApp.externalFileGrants.assertGranted(filePath);
    if (typeof data !== 'string') throw new Error('External file content must be text');
    await atomicWriteFileBlock(full, data);
  });

  ipcMain.handle('externalFile:stat', async (_event, filePath: unknown) => {
    const full = myCapacitorApp.externalFileGrants.assertGranted(filePath);
    const st = await fsPromises.stat(full);
    return {
      size: st.size,
      mtime: st.mtimeMs / 1000,
      ctime: st.birthtimeMs / 1000,
      isDirectory: false,
    };
  });
}
