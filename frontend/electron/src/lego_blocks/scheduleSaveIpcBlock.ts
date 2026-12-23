import { app, dialog, ipcMain, shell } from 'electron';
import * as fs from 'fs';
import * as path from 'path';
import { bootoutPlistBlock } from './launchctlBlock';
import { getPlistPathBlock } from './launchdPlistBlock';
import { armPmsetWakesForScheduleBlock } from './pmsetWakeBlock';
import { createScheduleSaverBlock, type ScheduleQuestionBlock } from './scheduleConsentBlock';
import { provisionSchedulerBlock } from './schedulerProvisionBlock';
import { readScheduleBlock, writeScheduleBlock } from './scheduleStorageBlock';

/** Cancel is the default, and closing the dialog is a no. */
async function askBlock({ message, detail, whole, isCut }: ScheduleQuestionBlock): Promise<boolean> {
  for (;;) {
    const { response } = await dialog.showMessageBox({
      type: 'warning',
      message,
      detail,
      buttons: isCut ? ['Cancel', 'Allow', 'Show All'] : ['Cancel', 'Allow'],
      defaultId: 0,
      cancelId: 0,
    });
    if (response !== 2) return response === 1;
    const file = path.join(app.getPath('userData'), 'schedule-to-check.txt');
    await fs.promises.writeFile(file, whole, { encoding: 'utf-8', mode: 0o600 });
    await shell.openPath(file);
  }
}

/** `schedules:save`: the person is asked about a new or changed command (scheduleConsentBlock.ts),
 *  then the schedule is written and handed to launchd as at the app's start. */
export function registerScheduleSaveIpcBlock(): void {
  const save = createScheduleSaverBlock({ read: readScheduleBlock, write: writeScheduleBlock, hasJob: label => fs.existsSync(getPlistPathBlock(label)), ask: askBlock });
  ipcMain.handle('schedules:save', async (_event, raw: unknown) => {
    const saved = await save(raw);
    if (saved.managedBy !== 'thinking-space') return saved;
    try {
      const result = await provisionSchedulerBlock();
      const mine = result.scheduleResults.find(row => row.label === saved.label);
      if (mine?.error) console.warn(`[schedules] save provision: ${mine.error}`);
    } catch (err) {
      console.warn('[schedules] save provision failed', err);
    }
    if (!saved.enabled) await bootoutPlistBlock(saved.label).catch(() => undefined);
    // Wake times are set again, so the Mac wakes for the new ones; the old ones of this label go first
    await armPmsetWakesForScheduleBlock(saved).catch(err => console.warn('[pmset] arm after save failed', err));
    return saved;
  });
}
