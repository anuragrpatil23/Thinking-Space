// Scheduler self-provisioning. Runs on every Electron launch:
//   1. Copy runner.mjs from app resources to ~/.thinking-space/scheduler/.
//   2. For every user schedule (managedBy: thinking-space) write a plist that
//      invokes Electron-as-Node against runner.mjs. Bootstrap if changed.
//   3. Provision the built-in agents (heartbeat-check, catchup-check,
//      telegram-poll) — each only when this machine has something for it to
//      do (see schedulerBuiltinNeedBlock), and removed again when it doesn't.
//
// The whole flow is idempotent: identical state in → no writes, no launchctl.
// Source of truth is single: this code. install.sh and any external manifest
// have been removed.

import { app } from 'electron';
import * as fs from 'fs';
import * as path from 'path';
import {
  buildBuiltinPlistBlock,
  buildWindowStopPlistBlock,
  getPlistPathBlock,
  getStopLabelBlock,
  type PlistBuildContextBlock,
} from './launchdPlistBlock';
import {
  bootstrapPlistBlock,
  bootstrapByLabelBlock,
  bootoutPlistBlock,
  getLaunchctlStatusBlock,
  loadPlistBlock,
  removePlistBlock,
  writePlistBlock,
  writeRawPlistBlock,
} from './launchctlBlock';
import {
  needsCatchupAgentBlock,
  needsHeartbeatAgentBlock,
  needsTelegramPollAgentBlock,
} from './schedulerBuiltinNeedBlock';
import {
  listSchedulesBlock,
  readScheduleBlock,
  type ScheduleSpecBlock,
} from './scheduleStorageBlock';

const HEARTBEAT_LABEL = 'com.thinkingspace.scheduler.heartbeat-check';
const HEARTBEAT_INTERVAL_SECONDS = 6 * 60 * 60; // every 6 hours

const CATCHUP_LABEL = 'com.thinkingspace.scheduler.catchup-check';
const CATCHUP_INTERVAL_SECONDS = 5 * 60; // every 5 minutes

const TELEGRAM_POLL_LABEL = 'com.thinkingspace.scheduler.telegram-poll';
// Each invocation long-polls Bot API for ~25s, so the effective cadence is
// poll → ~5s idle → next poll. Latency from user reply to Claude resume is
// 0–30s.
const TELEGRAM_POLL_INTERVAL_SECONDS = 30;

const RUNNER_RELATIVE_PATH = path.join('scheduler', 'runner.mjs');
// Sibling ESM modules that runner.mjs imports at load time. Must be copied
// into the install dir alongside runner.mjs, otherwise the launchd-spawned
// runner can't resolve them.
const RUNNER_SIBLING_MODULES = [
  path.join('scheduler', 'claudeSessionCleanupBlock.mjs'),
  path.join('scheduler', 'schedulerStateBlock.mjs'),
  path.join('scheduler', 'scheduleTimesBlock.mjs'),
  path.join('scheduler', 'schedulerNotifyBlock.mjs'),
] as const;

function getInstallDirBlock(): string {
  return path.join(app.getPath('home'), '.thinking-space', 'scheduler');
}

// Same file runner.mjs reads its Telegram credentials from (SECRETS_PATH).
function readSecretsBlock(): unknown {
  try {
    return JSON.parse(
      fs.readFileSync(path.join(app.getPath('home'), '.thinking-space', 'secrets.json'), 'utf-8'),
    );
  } catch {
    return null;
  }
}

function getInstalledRunnerPathBlock(): string {
  return path.join(getInstallDirBlock(), 'runner.mjs');
}

// Exported so other main-process code (e.g. Run Now IPC) can shell out to the
// same runner binary launchd uses, instead of duplicating its spawn logic.
export function getInstalledRunnerPath(): string {
  return getInstalledRunnerPathBlock();
}

function resolveSourcePathBlock(relativePath: string): string {
  // Packaged: process.resourcesPath is .../Thinking Space.app/Contents/Resources/
  // Dev:      Resources path resolves to node_modules/electron/dist/.../Resources,
  //           which does NOT contain our bundled runner. Fall back to the repo.
  if (app.isPackaged) {
    return path.join(process.resourcesPath, relativePath);
  }
  // __dirname in dev is .../frontend/electron/build/src/lego_blocks
  return path.resolve(__dirname, '..', '..', '..', 'resources', relativePath);
}

function copyIfChanged(
  relativePath: string,
  installDir: string,
): { path: string; changed: boolean } {
  const src = resolveSourcePathBlock(relativePath);
  // Preserve the sub-directory structure (`scheduler/foo.mjs`) so imports
  // between the copied files resolve identically to how they resolve at
  // source.
  const dst = path.join(installDir, path.basename(relativePath));
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  const srcContent = fs.readFileSync(src, 'utf-8');
  let dstContent: string | null = null;
  try { dstContent = fs.readFileSync(dst, 'utf-8'); } catch { /* missing */ }
  if (dstContent === srcContent) return { path: dst, changed: false };
  const tmp = `${dst}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, srcContent, { encoding: 'utf-8', mode: 0o755 });
  fs.renameSync(tmp, dst);
  return { path: dst, changed: true };
}

function copyRunnerAndSiblingsIfChanged(): { path: string; changed: boolean } {
  const installDir = getInstallDirBlock();
  fs.mkdirSync(installDir, { recursive: true });
  // The runner last: launchd may start it at any moment, and a new runner
  // beside old or missing siblings does not start.
  let anySiblingChanged = false;
  for (const rel of RUNNER_SIBLING_MODULES) {
    const res = copyIfChanged(rel, installDir);
    if (res.changed) anySiblingChanged = true;
  }
  const runner = copyIfChanged(RUNNER_RELATIVE_PATH, installDir);
  return { path: runner.path, changed: runner.changed || anySiblingChanged };
}

function buildContextBlock(): PlistBuildContextBlock {
  return {
    electronBinary: process.execPath,
    runnerPath: getInstalledRunnerPathBlock(),
    userDataPath: app.getPath('userData'),
  };
}

export interface ProvisionResultBlock {
  runnerInstalledAt: string;
  runnerChanged: boolean;
  scheduleResults: Array<{ label: string; changed: boolean; bootstrapped: boolean; error?: string }>;
  heartbeat: { changed: boolean; bootstrapped: boolean; error?: string };
  catchup: { changed: boolean; bootstrapped: boolean; error?: string };
  telegramPoll: { changed: boolean; bootstrapped: boolean; error?: string };
}

// A plist that is right on disk says nothing about launchd: a load that failed
// once would otherwise leave the schedule dead for good. Loaded without a
// bootout first, which would end a run that is going on.
async function loadIfMissingBlock(label: string): Promise<boolean> {
  const { loaded } = await getLaunchctlStatusBlock(label);
  if (loaded) return false;
  await loadPlistBlock(label);
  return true;
}

async function provisionScheduleBlock(
  spec: ScheduleSpecBlock,
  ctx: PlistBuildContextBlock,
): Promise<{ label: string; changed: boolean; bootstrapped: boolean; error?: string }> {
  try {
    const { changed } = await writePlistBlock(spec, ctx);

    // Window-kind schedules have a paired stop plist that fires SIGTERM at
    // the end of the window. Write/bootstrap it alongside the start plist.
    let stopChanged = false;
    if (spec.schedule.kind === 'window') {
      const stopLabel = getStopLabelBlock(spec);
      const stopContent = buildWindowStopPlistBlock(spec, ctx);
      const result = await writeRawPlistBlock(stopLabel, stopContent);
      stopChanged = result.changed;
      if (!spec.enabled) {
        await bootoutPlistBlock(stopLabel);
      } else if (stopChanged) {
        await bootstrapByLabelBlock(stopLabel);
      } else {
        await loadIfMissingBlock(stopLabel);
      }
    } else if (fs.existsSync(getPlistPathBlock(getStopLabelBlock(spec)))) {
      // It was a window schedule before: nothing else would ever remove its end.
      await removePlistBlock(getStopLabelBlock(spec));
    }

    if (!spec.enabled) {
      // Disabled: ensure it's not loaded.
      await bootoutPlistBlock(spec.label);
      return { label: spec.label, changed: changed || stopChanged, bootstrapped: false };
    }
    if (changed) {
      await bootstrapPlistBlock(spec);
      return { label: spec.label, changed: changed, bootstrapped: true };
    }
    const loadedAgain = await loadIfMissingBlock(spec.label);
    return { label: spec.label, changed: stopChanged, bootstrapped: stopChanged || loadedAgain };
  } catch (err) {
    return {
      label: spec.label,
      changed: false,
      bootstrapped: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

async function provisionBuiltinAgent(
  label: string,
  command: string,
  intervalSeconds: number,
  ctx: PlistBuildContextBlock,
  needed: boolean = true,
): Promise<{ changed: boolean; bootstrapped: boolean; error?: string }> {
  try {
    if (!needed) {
      // Nothing for this agent to do on this machine: make sure it is neither
      // loaded nor left on disk for launchd to pick up at next login.
      const hadPlist = fs.existsSync(getPlistPathBlock(label));
      if (hadPlist) await removePlistBlock(label);
      return { changed: hadPlist, bootstrapped: false };
    }
    const content = buildBuiltinPlistBlock(label, command, intervalSeconds, ctx);
    const { changed } = await writeRawPlistBlock(label, content);
    if (changed) {
      // bootout-then-bootstrap so launchd reloads the new content
      await bootstrapByLabelBlock(label);
      return { changed: true, bootstrapped: true };
    }
    // Plist on disk is right, but that says nothing about launchd: a bootstrap
    // that failed once (e.g. racing the bootout of a still-running job) used
    // to leave the agent unloaded forever, because "unchanged" skipped the
    // retry. Seen 2026-10-03: telegram-poll silently dead after a re-provision.
    const { loaded } = await getLaunchctlStatusBlock(label);
    if (!loaded) {
      await bootstrapByLabelBlock(label);
      return { changed: false, bootstrapped: true };
    }
    return { changed: false, bootstrapped: false };
  } catch (err) {
    return {
      changed: false,
      bootstrapped: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

let lastProvision: Promise<unknown> = Promise.resolve();

/** One at a time: the one of the start runs with the window already open, so a schedule can be saved during it. */
export function provisionSchedulerBlock(): Promise<ProvisionResultBlock> {
  const run = lastProvision.then(provisionOnceBlock);
  lastProvision = run.catch(() => undefined);
  return run;
}

/** Resolves when no provisioning runs: a schedule removed in the middle of one would be installed again by it. */
export async function provisionSettledBlock(): Promise<void> { await lastProvision; }

async function provisionOnceBlock(): Promise<ProvisionResultBlock> {
  const runner = copyRunnerAndSiblingsIfChanged();
  const ctx = buildContextBlock();

  const secrets = readSecretsBlock();
  const heartbeat = await provisionBuiltinAgent(
    HEARTBEAT_LABEL, 'heartbeat-check', HEARTBEAT_INTERVAL_SECONDS, ctx,
    needsHeartbeatAgentBlock(secrets),
  );
  const allSpecs = listSchedulesBlock();
  const catchup = await provisionBuiltinAgent(
    CATCHUP_LABEL, 'catchup-check', CATCHUP_INTERVAL_SECONDS, ctx,
    needsCatchupAgentBlock(allSpecs),
  );
  const telegramPoll = await provisionBuiltinAgent(
    TELEGRAM_POLL_LABEL, 'telegram-poll', TELEGRAM_POLL_INTERVAL_SECONDS, ctx,
    needsTelegramPollAgentBlock(secrets),
  );

  const specs = allSpecs.filter((s) => s.managedBy === 'thinking-space');
  const scheduleResults: ProvisionResultBlock['scheduleResults'] = [];
  for (const listed of specs) {
    // As it is now: it may have been changed or deleted since the list was read.
    const spec = readScheduleBlock(listed.key);
    if (!spec) continue;
    // A new runner needs no reload: launchd starts the file afresh for every
    // run, at the same path. A reload would end the runs going on now, at every
    // update of the app.
    scheduleResults.push(await provisionScheduleBlock(spec, ctx));
  }

  return {
    runnerInstalledAt: runner.path,
    runnerChanged: runner.changed,
    scheduleResults,
    heartbeat,
    catchup,
    telegramPoll,
  };
}
