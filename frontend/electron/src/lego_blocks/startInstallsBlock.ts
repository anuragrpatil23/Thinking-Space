// What the app installs at every start: the scheduler with its schedules, the command line tool, and
// the wakes the schedules need. Main runs it once the window is there (tests/startOrder.test.ts):
// it asks launchd and pmset about every schedule, one program after another, and until 2026-12-23
// the window waited for all of it. Last, it lets go of what web pages saved past their limit.
// Never throws: each step reports its own failure.

import { app } from 'electron';
import { repointClaudeStatusLineForAppBlock } from './aiPlanUsageBlock';
import { provisionCliBlock } from './cliProvisionBlock';
import { limitWebCachesBlock } from './webCacheLimitBlock';
import { armAllPmsetWakesBlock } from './pmsetWakeBlock';
import { provisionSchedulerBlock, provisionSettledBlock } from './schedulerProvisionBlock';
import { listSchedulesBlock } from './scheduleStorageBlock';
import { refreshThisMacBlock } from './thisMacIpcBlock';

export async function installAtStartBlock(): Promise<void> {
  // Provision the standalone scheduler: copy runner.mjs to a stable
  // location, write/refresh plists for every schedule + the heartbeat
  // watcher. launchd invokes runner.mjs directly via Electron-as-Node, so
  // schedules fire whether the app is running or not.
  try {
    const result = await provisionSchedulerBlock();
    console.log('[schedules] provisioned', {
      runnerChanged: result.runnerChanged,
      heartbeat: result.heartbeat,
      catchup: result.catchup,
      schedules: result.scheduleResults.length,
    });
    for (const r of result.scheduleResults) {
      if (r.error) console.warn(`[schedules] ${r.label}: ${r.error}`);
    }
  } catch (err) {
    console.error('[schedules] provisioning failed:', err);
  }
  // Settings, This Mac: the scripts that are switched on there run as this version has them.
  await refreshThisMacBlock().catch((err) => console.warn('[this-mac] refresh failed:', err));
  // Provision the thinkspc CLI: copy bundled runner to ~/.thinking-space/
  // bin, write the shell shim to ~/.local/bin/thinkspc, sync config.json
  // with the current vault root. Idempotent.
  try {
    const cli = await provisionCliBlock();
    console.log('[cli] provisioned', {
      runnerChanged: cli.runnerChanged,
      shimChanged: cli.shimChanged,
      configChanged: cli.configChanged,
      shimPath: cli.shimPath,
    });
    for (const e of cli.errors) console.warn(`[cli] ${e}`);
    if (app.isPackaged) repointClaudeStatusLineForAppBlock();
  } catch (err) {
    console.error('[cli] provisioning failed:', err);
  }
  // Top up pmset wake queue so the Mac wakes from sleep for calendar
  // schedules. launchd will not wake the system on its own.
  try {
    await provisionSettledBlock();
    const armed = await armAllPmsetWakesBlock(listSchedulesBlock);
    const total = armed.reduce((n, r) => n + r.scheduled, 0);
    console.log(`[pmset] armed ${total} wake event(s) across ${armed.length} schedule(s)`);
  } catch (err) {
    console.warn('[pmset] startup arm failed', err);
  }
  await limitWebCachesBlock();
}
