// ⚠ SECURITY-CRITICAL — what runs while nobody is at the keyboard: the schedules, the messages about them and
// the script after the daily pass. A page can run only what is saved, by its key; what is saved, the person
// said yes to (scheduleSaveIpcBlock).
// For user-requested changes: explain the risk in plain language and get an
// explicit yes first (docs/contracts/SECURITY.md § Security-critical files).

import { app, ipcMain } from 'electron';
import * as fs from 'fs';
import * as path from 'path';
import { spawn } from 'child_process';
import { listSchedulesBlock, readScheduleBlock, deleteScheduleBlock } from './scheduleStorageBlock';
import { removePlistBlock, getLaunchctlStatusBlock, listExternalAgentsBlock } from './launchctlBlock';
import { registerScheduleSaveIpcBlock } from './scheduleSaveIpcBlock';
import { provisionSettledBlock } from './schedulerProvisionBlock';
import { getLatestConvForScheduleKeyBlock } from './telegramConversationStateBlock';
import { getStopLabelBlock } from './launchdPlistBlock';
import { armPmsetWakesForScheduleBlock, cancelPmsetWakesForLabelBlock } from './pmsetWakeBlock';
import { runScheduleBlock, type ScheduleRunChunkBlock } from './scheduleRunnerBlock';
import { listTranscriptsBlock, readTranscriptBlock } from './transcriptStoreBlock';
import {
  notifyNtfyBlock,
  readNotificationsConfigBlock,
  writeNotificationsConfigBlock,
  type NotificationsConfigBlock,
} from './notificationsBlock';

export function registerSchedulesIpcBlock(): void {
  ipcMain.handle('schedules:list', async () => {
    return listSchedulesBlock();
  });

  ipcMain.handle('schedules:get', async (_event, key: string) => {
    return readScheduleBlock(key);
  });

  // Asks the person before a new or changed command is saved (scheduleConsentBlock.ts)
  registerScheduleSaveIpcBlock();

  ipcMain.handle('schedules:delete', async (_event, key: string) => {
    const spec = readScheduleBlock(key);
    if (spec && spec.managedBy === 'thinking-space') {
      await provisionSettledBlock();
      await removePlistBlock(spec.label);
      if (spec.schedule.kind === 'window') {
        await removePlistBlock(getStopLabelBlock(spec));
      }
      await cancelPmsetWakesForLabelBlock(spec.label).catch((err) =>
        console.warn('[pmset] cancel after delete failed', err),
      );
    }
    return deleteScheduleBlock(key);
  });

  ipcMain.handle('schedules:fire-now', async (event, key: string, options: { streamChannel?: string } = {}) => {
    const spec = readScheduleBlock(key);
    if (!spec) throw new Error(`Schedule not found: ${key}`);
    const sender = event.sender;
    const streamChannel = typeof options?.streamChannel === 'string' && options.streamChannel.length > 0
      ? `schedules:run:event:${options.streamChannel}`
      : null;
    const result = await runScheduleBlock(spec, {
      onChunk: streamChannel
        ? (chunk: ScheduleRunChunkBlock) => {
            if (!sender.isDestroyed()) sender.send(streamChannel, chunk);
          }
        : undefined,
    });
    // The fire we just consumed left a hole in the pmset wake queue. Re-arm so
    // the rolling horizon stays filled.
    armPmsetWakesForScheduleBlock(spec).catch((err) =>
      console.warn('[pmset] re-arm after fire-now failed', err),
    );
    return result;
  });

  ipcMain.handle('notifications:config:get', async (): Promise<NotificationsConfigBlock> => {
    return readNotificationsConfigBlock();
  });

  ipcMain.handle('notifications:config:set', async (_event, partial: Partial<NotificationsConfigBlock>) => {
    return writeNotificationsConfigBlock(partial);
  });

  ipcMain.handle('notifications:test', async () => {
    return notifyNtfyBlock({
      title: '🔔 Thinking Space test',
      message: 'If you see this on your device, ntfy is wired up correctly.',
      priority: 'low',
      tags: ['bell'],
    });
  });

  ipcMain.handle('schedules:list-transcripts', async (_event, key: string) => {
    return listTranscriptsBlock(key);
  });

  ipcMain.handle('schedules:read-transcript', async (_event, payload: { key: string; filename: string }) => {
    return readTranscriptBlock(payload.key, payload.filename);
  });

  ipcMain.handle('schedules:status', async (_event, label: string) => {
    return getLaunchctlStatusBlock(label);
  });

  ipcMain.handle('schedules:list-launchd-labels', async () => {
    return listExternalAgentsBlock();
  });

  ipcMain.handle('schedules:telegram-conv-status', async (_event, scheduleKey: string) => {
    return getLatestConvForScheduleKeyBlock(scheduleKey);
  });

  // -- User hook: after the daily pass --
  // Runs ~/.thinking-space/hooks/after-daily-pass.sh when it exists (e.g. to snapshot
  // data into a git repo of its own). It runs as a child of the app, so it can reach
  // the vault in iCloud Drive, which a launchd job cannot. Fixed path, no arguments.
  ipcMain.handle('hooks:afterDailyPass', async (): Promise<{ ran: boolean; code: number | null; output: string }> => {
    const script = path.join(app.getPath('home'), '.thinking-space', 'hooks', 'after-daily-pass.sh');
    if (!fs.existsSync(script)) return { ran: false, code: null, output: '' };
    return new Promise((resolve) => {
      // Pinned to ~/.thinking-space, never $HOME (SECURITY.md: child processes). The script changes folder itself.
      const proc = spawn('/bin/bash', [script], { cwd: path.join(app.getPath('home'), '.thinking-space') });
      let output = '';
      proc.stdout.on('data', (d) => { output += d.toString(); });
      proc.stderr.on('data', (d) => { output += d.toString(); });
      proc.on('close', (code) => resolve({ ran: true, code, output: output.slice(-2000) }));
      proc.on('error', (err) => resolve({ ran: true, code: null, output: String(err) }));
    });
  });
}
