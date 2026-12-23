// The doors from a page to the Claude Code sessions on this Mac, and no others.
// What is passed in is checked in claudeSessionTabsBlock.ts and claudeShownFilesBlock.ts.

import { execFile } from 'child_process';
import { BrowserWindow, dialog, ipcMain } from 'electron';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { resolveChildCwdBlock } from './childProcessCwdBlock';
import { createClaudeSessionLimitBlock } from './claudeSessionLimitBlock';
import { planClaudeSessionStartBlock } from './claudeSessionStartBlock';
import { createClaudeSessionTabsBlock } from './claudeSessionTabsBlock';
import { createClaudeSessionWarmBlock } from './claudeSessionWarmBlock';
import { createClaudeShownFilesBlock } from './claudeShownFilesBlock';
import { resolveClaudeCodeBinaryBlock } from './claudeUsageCommandBlock';
import { readNativeAiRootsBlock } from './nativeAiSessionsBlock';
import { registerThreadRoundsIpcBlock } from './threadRoundsIpcBlock';

/** The vault the command line uses as well, which is written at every launch (cliProvisionBlock.ts). */
function readVaultRoot(): string {
  try {
    const { vaultRoot } = JSON.parse(fs.readFileSync(path.join(os.homedir(), '.thinking-space', 'config.json'), 'utf-8')) as { vaultRoot?: unknown };
    if (typeof vaultRoot === 'string' && path.isAbsolute(vaultRoot)) return vaultRoot;
  } catch { /* said below */ }
  throw new Error('Which folder your projects are in is not known yet. Open the app again.');
}

export function registerClaudeSessionsIpcBlock(): void {
  const transcriptsDir = () => readNativeAiRootsBlock().claude;

  // List them, and bring one on screen in iTerm by its id alone.
  const tabs = createClaudeSessionTabsBlock({
    sessionsDir: path.join(os.homedir(), '.claude', 'sessions'),
    transcriptsDir,
    launchDir: path.join(os.tmpdir(), 'thinking-space-session-tabs'),
    limitStopIn: createClaudeSessionLimitBlock(path.join(os.homedir(), '.thinking-space', 'claude-limits.json')),
    warmUntilIn: createClaudeSessionWarmBlock(),
    isAlive: (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } },
    run: (program, args, stdin) => new Promise((resolve, reject) => {
      // Two minutes: the first time, macOS asks the person whether the app may control iTerm.
      const child = execFile(program, args, { cwd: resolveChildCwdBlock(), timeout: 120_000, maxBuffer: 8 * 1024 * 1024 }, (error, stdout, stderr) => {
        if (error) reject(new Error(error.killed ? 'timed out' : stderr || error.message));
        else resolve(stdout);
      });
      child.stdin?.end(stdin ?? '');
    }),
    // Takes no lock a session's own git could trip over, and starts no program the repository names.
    git: (folder, args) => new Promise((resolve, reject) => {
      execFile('git', ['--no-optional-locks', '-c', 'core.fsmonitor=false', '-c', 'core.hooksPath=/dev/null', '-C', folder, ...args], {
        cwd: resolveChildCwdBlock(), timeout: 20_000, maxBuffer: 16 * 1024 * 1024, env: { ...process.env, LC_ALL: 'C' },
      }, (error, stdout, stderr) => {
        if (error) reject(new Error(stderr || error.message));
        else resolve(stdout);
      });
    }),
    ending: {
      askToEnd: (pid, signal) => { process.kill(pid, signal); },
      stopInBackground: jobId => new Promise((resolve, reject) => {
        const claude = resolveClaudeCodeBinaryBlock();
        if (!claude) { reject(new Error('Claude Code was not found.')); return; }
        execFile(claude, ['stop', jobId], { cwd: resolveChildCwdBlock(), timeout: 20_000 }, error => (error ? reject(error) : resolve())).stdin?.end();
      }),
    },
  });
  ipcMain.handle('claudeSessions:list', async () => tabs.list());
  ipcMain.handle('claudeSessions:leftTabs', async () => tabs.leftTabs());
  ipcMain.handle('claudeSessions:showLeftTab', async (_event, id: unknown) => tabs.showLeftTab(id));
  ipcMain.handle('claudeSessions:leftTabChoices', async (_event, id: unknown) => tabs.leftTabChoices(id));
  // Close one: only an idle shell is in it, and the person says yes to it first.
  ipcMain.handle('claudeSessions:closeLeftTab', async (event, id: unknown) => {
    const found = await tabs.leftTab(id);
    if (!found.ok) return found;
    const { title, folder, place } = found.value;
    const options = {
      type: 'question' as const,
      buttons: ['Close the tab', 'Cancel'],
      // A key pressed as it appears closes nothing.
      defaultId: 1,
      cancelId: 1,
      message: `Close the iTerm tab “${title ?? `Tab ${place}`}”?`,
      detail: `No session runs in it, only a shell in\n${folder}\n\nWhat the tab still shows goes with it. The session's transcript is kept.`,
    };
    const owner = BrowserWindow.fromWebContents(event.sender);
    const { response } = owner ? await dialog.showMessageBox(owner, options) : await dialog.showMessageBox(options);
    return response === 0 ? tabs.closeLeftTab(id) : { ok: true, value: 'cancelled' };
  });
  ipcMain.handle('claudeSessions:leftovers', async () => tabs.leftovers());
  ipcMain.handle('claudeSessions:show', async (_event, id: unknown) => tabs.show(id));

  // Store or close one: it ends, and is opened again by `show`. The two differ only in the question, and in what the page keeps.
  // A page passes its id, and the person says yes to it by name.
  ipcMain.handle('claudeSessions:store', async (event, id: unknown, how: unknown) => {
    const isClosing = how === 'close';
    const found = await tabs.storing(id, isClosing);
    if (!found.ok) return found;
    const { name, unsavedFiles } = found.value;
    const options = {
      type: 'question' as const,
      buttons: [isClosing ? 'Close session' : 'Store', 'Cancel'],
      // A key pressed as it appears ends nothing.
      defaultId: 1,
      cancelId: 1,
      message: `${isClosing ? 'Close' : 'Store'} “${name}”?`,
      detail: [
        isClosing
          ? 'It ends, and its iTerm tab closes. Its transcript is kept, so it can still be found by searching.'
          : 'It closes, with its iTerm tab. Its transcript is kept, and a click on it under Stored resumes it where you left off.',
        'Words typed there and not sent, and timers it has set, are not kept.',
        unsavedFiles ? `${unsavedFiles === 1 ? 'One file in its folder is' : `${unsavedFiles} files in its folder are`} not committed. They stay as they are.` : '',
      ].filter(Boolean).join('\n\n'),
    };
    const owner = BrowserWindow.fromWebContents(event.sender);
    const { response } = owner ? await dialog.showMessageBox(owner, options) : await dialog.showMessageBox(options);
    return response === 0 ? tabs.store(found.value.id, isClosing) : { ok: true, value: 'cancelled' };
  });

  // Start one. A page asks; main makes what it starts with, and the person says yes to it, folder and first message in full.
  ipcMain.handle('claudeSessions:start', async (event, input: unknown) => {
    try {
      const plan = planClaudeSessionStartBlock(input, readVaultRoot());
      const open = await tabs.named(plan.name);
      if (open) return await tabs.show(open);
      const options = {
        type: 'question' as const,
        buttons: [...(plan.folders.length === 1 ? ['Start'] : plan.folders.map(folder => `Start in ${path.basename(folder)}`)), 'Cancel'],
        // A key pressed as it appears starts nothing.
        defaultId: plan.folders.length,
        cancelId: plan.folders.length,
        message: `Start a Claude Code session for ${plan.project}?`,
        detail: `It opens in a new iTerm tab as ${plan.name}, ${plan.folders.length === 1 ? 'in' : 'in one of'}\n${plan.folders.join('\n')}\n\nIts first message:\n${plan.words}`,
      };
      const owner = BrowserWindow.fromWebContents(event.sender);
      const { response } = owner ? await dialog.showMessageBox(owner, options) : await dialog.showMessageBox(options);
      const folder = plan.folders[response];
      return folder ? await tabs.start({ name: plan.name, folder, words: plan.words }) : { ok: true, value: 'cancelled' };
    } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : 'That could not be done.' };
    }
  });

  // What sessions showed, kept under the topic it was about.
  registerThreadRoundsIpcBlock();

  // The pictures a session showed the person, by session id and key alone.
  const shown = createClaudeShownFilesBlock({ transcriptsDir, tempDir: path.join('/tmp', `claude-${process.getuid?.() ?? 'none'}`) });
  ipcMain.handle('claudeSessions:shownFiles', async (_event, id: unknown) => shown.list(id));
  ipcMain.handle('claudeSessions:shownPicture', async (_event, id: unknown, key: unknown) => shown.picture(id, key));
}
