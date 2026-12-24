// ⚠ SECURITY-CRITICAL — how much of the AI plans is used, and the one place the app writes to another
// program's settings. No handler here takes an argument.
// For user-requested changes: explain the risk in plain language and get an
// explicit yes first (docs/contracts/SECURITY.md § Security-critical files).

import { ipcMain } from 'electron';
import {
  readAiPlanUsageBlock,
  readClaudeUsageLogBlock,
  connectClaudeStatusLineForAppBlock,
  disconnectClaudeStatusLineForAppBlock,
} from './aiPlanUsageBlock';

export function registerAiPlanUsageIpcBlock(): void {
  ipcMain.handle('ai:plan-usage:read', async () => {
    // Reads only local, first-party surfaces (the codex app-server and the
    // Claude status-line bridge file). No credential is read and no provider
    // endpoint is called from here — see aiPlanUsageBlock for why.
    try {
      return await readAiPlanUsageBlock();
    } catch {
      return [];
    }
  });

  // The one place the app writes to Claude Code's settings, and only on the
  // Connect button. Takes no arguments: the settings file, the wrapper and the
  // bundled script are all fixed paths resolved in main, so the renderer cannot
  // name a file to write or a command to install (SECURITY.md).
  ipcMain.handle('ai:plan-usage:claude-connect', async () => {
    try {
      return connectClaudeStatusLineForAppBlock();
    } catch {
      return { ok: false, reason: 'write-failed' };
    }
  });

  ipcMain.handle('ai:plan-usage:claude-disconnect', async () => {
    try {
      return disconnectClaudeStatusLineForAppBlock();
    } catch {
      return { ok: false, reason: 'write-failed' };
    }
  });

  ipcMain.handle('ai:usage-log:read', async () => {
    // Read-only, fixed location under ~/.thinking-space; takes no arguments, so
    // there is no renderer-supplied path to validate.
    try {
      return readClaudeUsageLogBlock();
    } catch {
      return '';
    }
  });
}
