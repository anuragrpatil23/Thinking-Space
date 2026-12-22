// The doors from a page to the Claude Code sessions on this Mac, and no others.
// What is passed in is checked in claudeSessionTabsBlock.ts and claudeShownFilesBlock.ts.

import { execFile } from 'child_process';
import { ipcMain } from 'electron';
import * as os from 'os';
import * as path from 'path';
import { resolveChildCwdBlock } from './childProcessCwdBlock';
import { createClaudeSessionTabsBlock } from './claudeSessionTabsBlock';
import { createClaudeShownFilesBlock } from './claudeShownFilesBlock';
import { readNativeAiRootsBlock } from './nativeAiSessionsBlock';

export function registerClaudeSessionsIpcBlock(): void {
  const transcriptsDir = () => readNativeAiRootsBlock().claude;

  // List them, and bring one on screen in iTerm by its id alone.
  const tabs = createClaudeSessionTabsBlock({
    sessionsDir: path.join(os.homedir(), '.claude', 'sessions'),
    transcriptsDir,
    launchDir: path.join(os.tmpdir(), 'thinking-space-session-tabs'),
    isAlive: (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } },
    run: (program, args, stdin) => new Promise((resolve, reject) => {
      // Two minutes: the first time, macOS asks the person whether the app may control iTerm.
      const child = execFile(program, args, { cwd: resolveChildCwdBlock(), timeout: 120_000, maxBuffer: 8 * 1024 * 1024 }, (error, stdout, stderr) => {
        if (error) reject(new Error(error.killed ? 'timed out' : stderr || error.message));
        else resolve(stdout);
      });
      child.stdin?.end(stdin ?? '');
    }),
  });
  ipcMain.handle('claudeSessions:list', async () => tabs.list());
  ipcMain.handle('claudeSessions:show', async (_event, id: unknown) => tabs.show(id));

  // The pictures a session showed the person, by session id and key alone.
  const shown = createClaudeShownFilesBlock({ transcriptsDir, tempDir: path.join('/tmp', `claude-${process.getuid?.() ?? 'none'}`) });
  ipcMain.handle('claudeSessions:shownFiles', async (_event, id: unknown) => shown.list(id));
  ipcMain.handle('claudeSessions:shownPicture', async (_event, id: unknown, key: unknown) => shown.picture(id, key));
}
