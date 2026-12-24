// ⚠ SECURITY-CRITICAL — folders outside the vault that the person linked. Every path a page gives is checked
// by linkedFoldersBlock after realpath; a papers folder and a code folder each answer only their own channels.
// For user-requested changes: explain the risk in plain language and get an
// explicit yes first (docs/contracts/SECURITY.md § Security-critical files).

import { app, dialog, ipcMain } from 'electron';
import * as fsPromises from 'fs/promises';
import * as path from 'path';
import { randomUUID } from 'crypto';
import {
  addLinkedFolderBlock,
  listLinkedFolderBlock,
  readLinkedFoldersBlock,
  readLinkedTextBlock,
  readLinkedCodeTextBlock,
  describeLinkedCodeBlock,
  watchLinkedCodeFolderBlock,
  readLinkedCodeDataBlock,
  readLinkedDocumentBytesBlock,
  readLinkedWeightsBlock,
  readLinkedDocumentTextBlock,
  statLinkedDocumentBlock,
  writeLinkedFoldersBlock,
} from './linkedFoldersBlock';
import { readLinkedFolderGitRemoteBlock } from './linkedFolderGitRemoteBlock';
import type { ElectronCapacitorApp } from '../setup';

// -- Linked folders --
// Folders outside the vault that the user picked. Only the native picker adds
// one; the renderer names a folder by id and never supplies a root. Code folders
// can be listed and read as text, and have no route to shell.openPath.
const linkedFoldersFile = () => path.join(app.getPath('userData'), 'linked-folders.json');
const linkedFolderOfKind = async (id: unknown, kind: 'papers' | 'code') => {
  const folder = (await readLinkedFoldersBlock(linkedFoldersFile())).find(item => item.id === id);
  if (!folder) throw new Error('That linked folder is no longer set up.');
  if (folder.kind !== kind) throw new Error('That linked folder cannot be used this way.');
  return folder;
};
const linkedPapersFolder = (id: unknown) => linkedFolderOfKind(id, 'papers');
const linkedFoldersWithStatus = async () => Promise.all((await readLinkedFoldersBlock(linkedFoldersFile())).map(async folder => ({
  ...folder,
  available: await fsPromises.stat(folder.path).then(stat => stat.isDirectory()).catch(() => false),
})));

/** The linked code folders whose GitHub repo is known, for the engines. */
export async function linkedCodeReposBlock(): Promise<Array<{ id: string; path: string; repo: string }>> {
  const folders = (await readLinkedFoldersBlock(linkedFoldersFile())).filter(folder => folder.kind === 'code');
  const rows = await Promise.all(folders.map(async folder => ({ id: folder.id, path: folder.path, repo: (await readLinkedFolderGitRemoteBlock(folder.path))?.repo ?? '' })));
  return rows.filter(row => row.repo);
}

export function registerLinkedFoldersIpcBlock(myCapacitorApp: Pick<ElectronCapacitorApp, 'getMainWindow'>): void {
  ipcMain.handle('linkedFolders:list', async () => linkedFoldersWithStatus());
  ipcMain.handle('linkedFolders:add', async (_event, kind: unknown) => {
    const result = await dialog.showOpenDialog(myCapacitorApp.getMainWindow(), {
      properties: ['openDirectory'],
      title: kind === 'code' ? 'Choose a code folder to link' : 'Choose your papers folder',
    });
    if (result.canceled || result.filePaths.length === 0) return linkedFoldersWithStatus();
    const file = linkedFoldersFile();
    await writeLinkedFoldersBlock(file, await addLinkedFolderBlock(await readLinkedFoldersBlock(file), result.filePaths[0], kind));
    return linkedFoldersWithStatus();
  });
  ipcMain.handle('linkedFolders:remove', async (_event, id: unknown) => {
    const file = linkedFoldersFile();
    await writeLinkedFoldersBlock(file, (await readLinkedFoldersBlock(file)).filter(folder => folder.id !== id));
    return linkedFoldersWithStatus();
  });
  ipcMain.handle('linkedFolders:listDir', async (_event, id: unknown, relPath: unknown) => listLinkedFolderBlock((await linkedPapersFolder(id)).path, relPath));
  ipcMain.handle('linkedFolders:readText', async (_event, id: unknown, relPath: unknown) => readLinkedTextBlock((await linkedPapersFolder(id)).path, relPath));
  // Each reads one path inside a linked code folder, after linkedFoldersBlock's realpath and containment checks.
  for (const [channel, read] of Object.entries({
    'linkedFolders:codeDescribe': describeLinkedCodeBlock, 'linkedFolders:codeRead': readLinkedCodeTextBlock, 'linkedFolders:codeReadData': readLinkedCodeDataBlock, 'linkedFolders:codeStat': statLinkedDocumentBlock,
    'linkedFolders:codeReadBytes': readLinkedDocumentBytesBlock, 'linkedFolders:codeReadWeights': readLinkedWeightsBlock, // weights: .pt / .safetensors, 512 MB, after the person's yes
  } satisfies Record<string, (root: string, relPath: unknown) => Promise<unknown>>)) ipcMain.handle(channel, async (_event, id: unknown, relPath: unknown) => read((await linkedFolderOfKind(id, 'code')).path, relPath));
  // A page that shows records from a code folder refreshes when the files change.
  // The event carries only the watch id; at most 16 watches at once, closed with
  // their window.
  const linkedCodeWatches = new Map<string, () => void>();
  ipcMain.handle('linkedFolders:codeWatch', async (event, id: unknown, relPath: unknown) => {
    if (linkedCodeWatches.size >= 16) throw new Error('Too many folders are being watched.');
    const watchId = randomUUID();
    const sender = event.sender;
    linkedCodeWatches.set(watchId, () => undefined); // its place is taken before the wait, so many calls at once stay at 16
    try {
      const stop = await watchLinkedCodeFolderBlock((await linkedFolderOfKind(id, 'code')).path, relPath, () => {
        if (!sender.isDestroyed()) sender.send('linkedFolders:codeChanged', watchId);
      });
      const close = () => { stop(); linkedCodeWatches.delete(watchId); };
      linkedCodeWatches.set(watchId, close);
      if (sender.isDestroyed()) close();
      else sender.once('destroyed', close);
    } catch (error) {
      linkedCodeWatches.delete(watchId);
      throw error;
    }
    return watchId;
  });
  ipcMain.handle('linkedFolders:codeUnwatch', async (_event, watchId: unknown) => {
    if (typeof watchId === 'string') linkedCodeWatches.get(watchId)?.();
  });
  // The GitHub repo each linked code folder was cloned from, so it can be read from GitHub where the folder
  // cannot be reached. Takes no arguments: main reads its own list, and returns only owner, name and branch.
  ipcMain.handle('linkedFolders:codeRemotes', async () => {
    const folders = (await readLinkedFoldersBlock(linkedFoldersFile())).filter(folder => folder.kind === 'code');
    const remotes = await Promise.all(folders.map(folder => readLinkedFolderGitRemoteBlock(folder.path)));
    return remotes.filter((remote): remote is NonNullable<typeof remote> => remote !== null);
  });
  ipcMain.handle('linkedFolders:docRead', async (_event, id: unknown, relPath: unknown) => readLinkedDocumentTextBlock((await linkedPapersFolder(id)).path, relPath));
  ipcMain.handle('linkedFolders:docReadBytes', async (_event, id: unknown, relPath: unknown) => readLinkedDocumentBytesBlock((await linkedPapersFolder(id)).path, relPath));
  ipcMain.handle('linkedFolders:docStat', async (_event, id: unknown, relPath: unknown) => statLinkedDocumentBlock((await linkedPapersFolder(id)).path, relPath));
}
