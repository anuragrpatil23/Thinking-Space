import { BrowserWindow, dialog, ipcMain, shell } from 'electron';
import * as fsPromises from 'fs/promises';
import * as path from 'path';
import { resolveInsideVaultBlock } from './vaultPathGuardBlock';

// A personal tab's "delete the files the person marked" (2026-12-20). Nothing else in the app
// deletes a file; this one moves files to the system's Trash (the Recycle Bin on Windows), never
// deletes them outright, and only after main itself asks the person: a native dialog that names
// how many files and how much, which no page can draw or click for them. The renderer checks the
// files are in the one folder the tab named and that a click asked for this (kit: trashTabFilesOrch).

export interface TabTrashRequestBlock {
  vaultRoot?: unknown;
  folder?: unknown;
  paths?: unknown;
}

export interface TabTrashAnswerBlock {
  trashed: string[];
  kept: { path: string; reason: string }[];
  cancelled: boolean;
}

const MAX_FILES = 500;

const sizeWords = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

export async function trashTabFilesBlock(request: TabTrashRequestBlock, owner: BrowserWindow | null): Promise<TabTrashAnswerBlock> {
  const { vaultRoot, folder, paths } = request ?? {};
  if (typeof vaultRoot !== 'string' || typeof folder !== 'string' || !folder.trim()) throw new Error('Name the vault and the folder the files are in.');
  if (!Array.isArray(paths) || paths.length === 0) throw new Error('Name at least one file.');
  if (paths.length > MAX_FILES) throw new Error(`At most ${MAX_FILES} files at a time.`);
  const prefix = `${folder.replace(/\/+$/, '')}/`;
  const files: { rel: string; full: string; size: number }[] = [];
  const kept: TabTrashAnswerBlock['kept'] = [];
  for (const rel of paths) {
    if (typeof rel !== 'string' || !rel.startsWith(prefix) || rel.slice(prefix.length).includes('/')) {
      kept.push({ path: String(rel), reason: `not directly in ${folder}` });
      continue;
    }
    try {
      const full = resolveInsideVaultBlock(vaultRoot, rel);
      const stat = await fsPromises.lstat(full);
      if (!stat.isFile()) kept.push({ path: rel, reason: 'not a file' });
      else files.push({ rel, full, size: stat.size });
    } catch {
      kept.push({ path: rel, reason: 'not found' });
    }
  }
  if (files.length === 0) return { trashed: [], kept, cancelled: false };
  const total = files.reduce((sum, file) => sum + file.size, 0);
  const trashWord = process.platform === 'win32' ? 'Recycle Bin' : 'Trash';
  const options = {
    type: 'warning' as const,
    buttons: [`Move to ${trashWord}`, 'Cancel'],
    defaultId: 1,
    cancelId: 1,
    message: `Move ${files.length} file${files.length === 1 ? '' : 's'} (${sizeWords(total)}) to the ${trashWord}?`,
    detail: `From ${folder}:\n${files.slice(0, 8).map((file) => path.basename(file.rel)).join('\n')}${files.length > 8 ? `\n…and ${files.length - 8} more` : ''}\n\nThey can be put back from the ${trashWord}.`,
  };
  const { response } = owner ? await dialog.showMessageBox(owner, options) : await dialog.showMessageBox(options);
  if (response !== 0) return { trashed: [], kept: [...kept, ...files.map((file) => ({ path: file.rel, reason: 'cancelled' }))], cancelled: true };
  const trashed: string[] = [];
  for (const file of files) {
    try {
      await shell.trashItem(file.full);
      trashed.push(file.rel);
    } catch (error) {
      kept.push({ path: file.rel, reason: error instanceof Error ? error.message : 'could not be moved' });
    }
  }
  return { trashed, kept, cancelled: false };
}

export function registerTabFileTrashIpcBlock(): void {
  ipcMain.handle('tabFiles:trash', async (event, request: TabTrashRequestBlock) => trashTabFilesBlock(request, BrowserWindow.fromWebContents(event.sender)));
}
