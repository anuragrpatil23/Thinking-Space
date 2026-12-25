// ⚠ SECURITY-CRITICAL — what a page may read and change in a vault. Every handler takes a folder and a
// path from an untrusted page: each goes through vaultPathGuardBlock before anything touches the disk,
// a change through resolveVaultChangeBlock, and vault:git runs only the commands in vaultGitBlock.
// For user-requested changes: explain the risk in plain language and get an
// explicit yes first (docs/contracts/SECURITY.md § Security-critical files).

import { ipcMain } from 'electron';
import { openVaultPathBlock } from './openVaultPathBlock';
import { runVaultGitBlock } from './vaultGitBlock';
import { deletePathBlock } from './deletePathBlock';
import * as fsPromises from 'fs/promises';
import * as path from 'path';
import { mintVaultHtmlPageUrlBlock } from './vaultHtmlPageBlock';
import {
  assertAuthorizedVaultRootBlock,
  resolveInsideVaultBlock,
  resolveVaultChangeBlock,
  makeVaultFolderBlock,
} from './vaultPathGuardBlock';
import { atomicWriteForPageBlock } from './atomicWriteBlock';
import { EXCLUDED_DIRS } from './vaultConstantsBlock';
import { walkVaultBlock } from './vaultWalkBlock';
import type { ElectronCapacitorApp } from '../setup';

const assertInsideVault = resolveInsideVaultBlock;

/** What a page sends as `expected`: text, null or nothing. Anything else is refused, not guessed at. */
function checkedExpectedBlock(expected: unknown): string | null | undefined {
  if (expected === undefined || expected === null || typeof expected === 'string') return expected as string | null | undefined;
  throw new Error('What the file is expected to hold must be text, null or left out. Nothing was written.');
}

export function registerVaultFilesIpcBlock(myCapacitorApp: Pick<ElectronCapacitorApp, 'getCustomURLScheme'>): void {
  // -- Read file --
  ipcMain.handle('vault:read', async (_event, vaultRoot: string, relPath: string) => {
    const full = assertInsideVault(vaultRoot, relPath);
    const stat = await fsPromises.stat(full);
    if (stat.isDirectory()) {
      throw new Error(`Path is a directory, expected a file: ${relPath}`);
    }
    return fsPromises.readFile(full, 'utf-8');
  });

  // -- Write file; with `expected`, only over exactly that text (null: only where no file is) --
  ipcMain.handle('vault:write', async (_event, vaultRoot: string, relPath: string, data: string, expected?: unknown) => {
    const [base, full] = [checkedExpectedBlock(expected), resolveVaultChangeBlock(vaultRoot, relPath)];
    // Atomic: a crash mid-write must never leave a truncated note. See
    // docs/contracts/DURABILITY.md — plain writeFile O_TRUNCs first, so the
    // failure mode was losing the whole file, not just the newest keystrokes.
    await atomicWriteForPageBlock(full, data, base);
  });

  // -- Read bytes (base64) --
  ipcMain.handle('vault:readBytesBase64', async (_event, vaultRoot: string, relPath: string) => {
    const full = assertInsideVault(vaultRoot, relPath);
    const stat = await fsPromises.stat(full);
    if (stat.isDirectory()) {
      throw new Error(`Path is a directory, expected a file: ${relPath}`);
    }
    const bytes = await fsPromises.readFile(full);
    return bytes.toString('base64');
  });

  // -- Write bytes (base64) --
  ipcMain.handle('vault:writeBytesBase64', async (_event, vaultRoot: string, relPath: string, base64Data: string, expected?: unknown) => {
    const [base, full] = [checkedExpectedBlock(expected), resolveVaultChangeBlock(vaultRoot, relPath)];
    const bytes = Buffer.from(base64Data, 'base64');
    await atomicWriteForPageBlock(full, bytes, typeof base === 'string' ? Buffer.from(base, 'base64') : base);
  });

  // -- List a folder's files with their modification times --
  // For caches that re-read only what changed (the feed's article index). Files
  // only, same path validation as vault:list; hidden files skipped.
  ipcMain.handle('vault:listFileStats', async (_event, vaultRoot: string, relPath: string) => {
    const full = assertInsideVault(vaultRoot, relPath || '.');
    const entries = await fsPromises.readdir(full, { withFileTypes: true }).catch(() => []);
    const files = entries.filter((e) => e.isFile() && !e.name.startsWith('.'));
    return Promise.all(files.map(async (e) => {
      const st = await fsPromises.stat(path.join(full, e.name));
      return { name: e.name, mtimeMs: st.mtimeMs, size: st.size };
    }));
  });

  // -- List directory (returns { files, folders }) --
  ipcMain.handle('vault:list', async (_event, vaultRoot: string, relPath: string) => {
    const full = assertInsideVault(vaultRoot, relPath || '.');
    const entries = await fsPromises.readdir(full, { withFileTypes: true });
    const files: string[] = [];
    const folders: string[] = [];
    for (const e of entries) {
      if (e.name.startsWith('.') || EXCLUDED_DIRS.has(e.name)) continue;
      if (e.isDirectory()) {
        folders.push(e.name);
        continue;
      }
      if (e.isFile()) {
        files.push(e.name);
        continue;
      }
      if (e.isSymbolicLink()) {
        try {
          const targetStat = await fsPromises.stat(path.join(full, e.name));
          if (targetStat.isDirectory()) folders.push(e.name);
          else if (targetStat.isFile()) files.push(e.name);
        } catch {
          // skip broken symlink
        }
        continue;
      }
      // Fallback for unknown dirent types (Windows/junction edge cases).
      try {
        const targetStat = await fsPromises.stat(path.join(full, e.name));
        if (targetStat.isDirectory()) folders.push(e.name);
        else if (targetStat.isFile()) files.push(e.name);
      } catch {
        // skip unreadable entry
      }
    }
    return { files, folders };
  });

  // -- Walk vault --
  ipcMain.handle('vault:walk', async (_event, vaultRoot: string, extensions: string[], under?: unknown) => (
    walkVaultBlock(assertAuthorizedVaultRootBlock(vaultRoot), extensions, under as string | undefined)
  ));

  // -- Stat --
  ipcMain.handle('vault:stat', async (_event, vaultRoot: string, relPath: string) => {
    const full = assertInsideVault(vaultRoot, relPath);
    const st = await fsPromises.stat(full);
    return {
      size: st.size,
      mtime: st.mtimeMs / 1000,
      ctime: st.birthtimeMs / 1000,
      isDirectory: st.isDirectory(),
      // The rest is of what a link points at; only that it is one is told, not where it leads
      isLink: (await fsPromises.lstat(full)).isSymbolicLink(),
    };
  });

  // -- Exists --
  ipcMain.handle('vault:exists', async (_event, vaultRoot: string, relPath: string) => {
    const full = assertInsideVault(vaultRoot, relPath);
    try {
      await fsPromises.access(full);
      return true;
    } catch {
      return false;
    }
  });

  // -- Mkdir --
  ipcMain.handle('vault:mkdir', async (_event, vaultRoot: string, relPath: string) => makeVaultFolderBlock(vaultRoot, relPath));

  // -- Rename path --
  ipcMain.handle('vault:rename', async (_event, vaultRoot: string, fromRelPath: string, toRelPath: string) => {
    const fromFull = resolveVaultChangeBlock(vaultRoot, fromRelPath);
    const toFull = resolveVaultChangeBlock(vaultRoot, toRelPath);
    await fsPromises.mkdir(path.dirname(toFull), { recursive: true });
    await fsPromises.rename(fromFull, toFull);
  });

  // -- Delete path --
  ipcMain.handle('vault:delete', async (_event, vaultRoot: string, relPath: string, recursive = true) => {
    await deletePathBlock(resolveVaultChangeBlock(vaultRoot, relPath), Boolean(recursive));
  });

  // -- Copy path --
  ipcMain.handle('vault:copy', async (_event, vaultRoot: string, fromRelPath: string, toRelPath: string) => {
    const fromFull = assertInsideVault(vaultRoot, fromRelPath);
    const toFull = resolveVaultChangeBlock(vaultRoot, toRelPath);
    await fsPromises.mkdir(path.dirname(toFull), { recursive: true });
    await fsPromises.cp(fromFull, toFull, { recursive: true, force: false, errorOnExist: true });
  });

  // -- Show a path in the file manager, or open it with its app; what would run is only shown (openVaultPathBlock.ts) --
  ipcMain.handle('vault:reveal', async (_event, vaultRoot: string, relPath: string) => openVaultPathBlock(assertInsideVault(vaultRoot, relPath), true));
  ipcMain.handle('vault:openPath', async (_event, vaultRoot: string, relPath: string) => openVaultPathBlock(assertInsideVault(vaultRoot, relPath)));

  // -- Git: the few whole commands the app gives (vaultGitBlock.ts) --
  ipcMain.handle('vault:git', async (_event, vaultRoot: string, args: unknown) => runVaultGitBlock(assertAuthorizedVaultRootBlock(vaultRoot), args));

  // URL a vault HTML page loads from in its webview. The path guard runs inside
  // the mint; only the page's own folder becomes readable (vaultHtmlPageBlock).
  ipcMain.handle('vault:htmlPage:url', async (_event, vaultRoot: string, pagePath: string) => {
    if (typeof pagePath !== 'string' || !pagePath.trim()) {
      throw new Error('vault:htmlPage:url requires a page path.');
    }
    return mintVaultHtmlPageUrlBlock(myCapacitorApp.getCustomURLScheme(), vaultRoot, pagePath);
  });
}
