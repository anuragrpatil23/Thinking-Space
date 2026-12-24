// ⚠ SECURITY-CRITICAL — the transcripts of Claude Code and Codex, read only. The path is checked against the
// sessions folder in nativeAiSessionsBlock; another folder is read only after the person confirmed it here.
// For user-requested changes: explain the risk in plain language and get an
// explicit yes first (docs/contracts/SECURITY.md § Security-critical files).

import { BrowserWindow, dialog, ipcMain, session } from 'electron';
import {
  listNativeAiSessionsBlock,
  readNativeAiSessionSinceBlock,
  readNativeAiSessionPieceBlock,
  readNativeAiSessionBetweenBlock,
  readNativeAiSessionBlock,
  readNativeAiRootsBlock,
  writeNativeAiRootsBlock,
  newNativeAiRootsBlock,
  readClaudeHistoryBlock,
  type NativeAiSource,
} from './nativeAiSessionsBlock';
import type { ElectronCapacitorApp } from '../setup';

export function registerNativeAiSessionsIpcBlock(myCapacitorApp: Pick<ElectronCapacitorApp, 'getMainWindow'>): void {
  // -- Native AI session stores (read-only, locked to the configured roots;
  //    defaults: ~/.claude/projects + ~/.codex/sessions) --
  ipcMain.handle('nativeAiSessions:list', async () => {
    return listNativeAiSessionsBlock();
  });
  ipcMain.handle('nativeAiSessions:read', async (_event, source: NativeAiSource, relPath: string) => readNativeAiSessionBlock(source, relPath));
  ipcMain.handle('nativeAiSessions:readPiece', async (_event, source: NativeAiSource, relPath: string, offset: number) => readNativeAiSessionPieceBlock(source, relPath, offset));
  ipcMain.handle('nativeAiSessions:readBetween', async (_event, source: NativeAiSource, relPath: string, startMs: number, endMs: number) => readNativeAiSessionBetweenBlock(source, relPath, startMs, endMs));
  ipcMain.handle('nativeAiSessions:readSince', async (_event, source: NativeAiSource, relPath: string, sinceMs: number) => readNativeAiSessionSinceBlock(source, relPath, sinceMs));
  ipcMain.handle('nativeAiSessions:getRoots', async () => {
    return readNativeAiRootsBlock();
  });
  ipcMain.handle(
    'nativeAiSessions:setRoots',
    async (event, roots: Partial<Record<NativeAiSource, string | null>>) => {
      // A folder the renderer names is not trusted until the user confirms it
      // here, in main. Resetting to the default, or re-sending the root already
      // in use, asks nothing.
      for (const { source, root } of newNativeAiRootsBlock(roots)) {
        const window = BrowserWindow.fromWebContents(event.sender) ?? myCapacitorApp.getMainWindow();
        const choice = await dialog.showMessageBox(window, {
          type: 'question',
          buttons: ['Read Sessions From Here', 'Cancel'],
          defaultId: 1,
          cancelId: 1,
          message: `Read ${source === 'claude' ? 'Claude' : 'Codex'} sessions from this folder?`,
          detail: `${root}\n\nThinking Space will read the session transcripts (.jsonl files) in this folder.`,
        });
        if (choice.response !== 0) throw new Error('Session folder was not confirmed.');
      }
      return writeNativeAiRootsBlock(roots);
    },
  );
  ipcMain.handle('nativeAiSessions:readClaudeHistory', async () => {
    return readClaudeHistoryBlock();
  });
}
