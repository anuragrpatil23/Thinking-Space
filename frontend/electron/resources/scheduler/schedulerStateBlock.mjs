// What the scheduler's runner remembers between runs: which time of each
// schedule was done, and who is running now. Several runners can be alive at
// once (one per schedule, plus catch-up), so every change is made under a lock.
// Rules: docs/reference/blocks/schedules.md

import { execFileSync } from 'node:child_process';
import { appendFileSync, closeSync, fsyncSync, mkdirSync, openSync, readdirSync, readFileSync,
         renameSync, rmSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';

export const HOME = homedir();
// Given by the Electron provisioner through the plist's EnvironmentVariables:
// app.getPath('userData') is the only right value. The fallback is a guess.
export const USERDATA = process.env.THINKING_SPACE_USERDATA
  ?? join(HOME, 'Library', 'Application Support', 'Thinking Space');
export const STATE_DIR = join(HOME, '.thinking-space', 'scheduler');
export const LOG_PATH = join(STATE_DIR, 'runner.log');
const STATE_PATH = join(STATE_DIR, 'state.json');
const STATE_LOCK_PATH = join(STATE_DIR, 'state.lock');
const LOCKS_DIR = join(STATE_DIR, 'locks');

// A lock that does not say whose it is (cut off while it was written) counts
// as left behind after this long.
const UNREADABLE_LOCK_STALE_MS = 20 * 60 * 1000;
const STATE_LOCK_STALE_MS = 10 * 1000;

export function ensureDir(path) {
  mkdirSync(path, { recursive: true });
}

export function readJsonOr(path, fallback) {
  try { return JSON.parse(readFileSync(path, 'utf-8')); }
  catch { return fallback; }
}

export const writeJsonAtomic = (path, value) => writeTextAtomic(path, JSON.stringify(value, null, 2));

// The steps of the app's atomicWriteBlock.ts, which this program cannot import: on disk before the rename.
export function writeTextAtomic(path, text, mode = 0o600) {
  ensureDir(dirname(path));
  const tmp = `${path}.${process.pid}.tmp`;
  try {
    const fd = openSync(tmp, 'w', mode);
    try { writeFileSync(fd, text, { encoding: 'utf-8' }); fsyncSync(fd); } finally { closeSync(fd); }
    renameSync(tmp, path);
  } catch (err) {
    rmSync(tmp, { force: true });
    throw err;
  }
}

export function nowIso() { return new Date().toISOString(); }

export function logEvent(event) {
  try {
    ensureDir(STATE_DIR);
    appendFileSync(LOG_PATH, JSON.stringify({ ts: nowIso(), ...event }) + '\n', { encoding: 'utf-8' });
  } catch (err) { console.warn('[log] append failed', err.message); }
}

// ---------- state ----------

export function readState() {
  const state = readJsonOr(STATE_PATH, null);
  return { lastUpdated: null, ...state, schedules: state?.schedules ?? {} };
}

/**
 * The same for whoever acts on it. A file that is there and cannot be read
 * throws: taken for empty, every schedule would count as not done, be run
 * again, and the memory of the others be written over.
 */
export function readStateToChange() {
  try { readFileSync(STATE_PATH); }
  catch (err) { if (err.code !== 'ENOENT') throw err; }
  return readState();
}

function pause(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

/** Read, change and write the state with no other runner in between. */
export function updateState(change) {
  ensureDir(STATE_DIR);
  let fd = null;
  // Reading and writing takes a few milliseconds; ten seconds means its holder died.
  while (fd === null) {
    try { fd = openSync(STATE_LOCK_PATH, 'wx', 0o600); }
    catch (err) {
      if (err.code !== 'EEXIST') throw err;
      let ageMs = 0;
      try { ageMs = Date.now() - statSync(STATE_LOCK_PATH).mtimeMs; } catch { continue; }
      if (Math.abs(ageMs) > STATE_LOCK_STALE_MS) rmSync(STATE_LOCK_PATH, { force: true });
      else pause(10);
    }
  }
  try {
    const state = readStateToChange();
    change(state);
    state.lastUpdated = nowIso();
    writeJsonAtomic(STATE_PATH, state);
  } finally {
    closeSync(fd);
    rmSync(STATE_LOCK_PATH, { force: true });
  }
}

export function updateScheduleState(key, patch) {
  updateState((state) => {
    state.schedules[key] = { ...(state.schedules[key] ?? {}), ...patch };
  });
}

// ---------- one run of a schedule at a time ----------

function lockPathFor(key) {
  return join(LOCKS_DIR, `${key}.lock`);
}

// Alive, and a runner: after a restart the number may belong to anything.
function isRunnerAlive(pid) {
  try {
    const command = execFileSync('/bin/ps', ['-ww', '-o', 'command=', '-p', String(pid)], {
      cwd: STATE_DIR, encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'],
    });
    return command.includes('runner.mjs');
  } catch (err) {
    // ps answers 1 for "no such process". Anything else is no answer: assume alive.
    return err.status !== 1;
  }
}

function isLeftBehind(path) {
  const owner = readJsonOr(path, null);
  if (Number.isInteger(owner?.pid)) return !isRunnerAlive(owner.pid);
  try { return Date.now() - statSync(path).mtimeMs > UNREADABLE_LOCK_STALE_MS; }
  catch { return false; }
}

/**
 * Remove the lock of a run whose runner is gone (a crash, a power cut, a
 * restart) and return what it said, or null when there is none. How long a run
 * takes says nothing: a long one keeps its lock.
 */
export function clearLeftBehindLock(key) {
  const path = lockPathFor(key);
  if (!isLeftBehind(path)) return null;
  const mine = `${path}.${process.pid}.left`;
  // Of two runners that see it, one gets it.
  try { renameSync(path, mine); } catch { return null; }
  const owner = readJsonOr(mine, {});
  if (Number.isInteger(owner.pid) && isRunnerAlive(owner.pid)) {
    // Someone else cleared it and took a new one in between: give theirs back.
    try { renameSync(mine, path); } catch { /* gone */ }
    return null;
  }
  rmSync(mine, { force: true });
  logEvent({ kind: 'lock_left_behind', key, startedAt: owner.startedAt ?? null, origin: owner.origin ?? null });
  return { startedAt: owner.startedAt ?? null };
}

/** Whether the runner of a run that is going on is alive, so that what it wrote down of it holds. */
export function isRunGoingOn(key) {
  return lockedKeys().includes(key) && !isLeftBehind(lockPathFor(key));
}

export function lockedKeys() {
  try { return readdirSync(LOCKS_DIR).filter((f) => f.endsWith('.lock')).map((f) => f.slice(0, -'.lock'.length)); }
  catch { return []; }
}

export function tryAcquireLock(key, origin) {
  ensureDir(LOCKS_DIR);
  const path = lockPathFor(key);
  let fd;
  try { fd = openSync(path, 'wx', 0o600); }
  catch (err) {
    if (err.code === 'EEXIST') return null;
    throw err;
  }
  try {
    writeFileSync(fd, JSON.stringify({ pid: process.pid, origin, startedAt: nowIso() }), { encoding: 'utf-8' });
  } catch (err) {
    rmSync(path, { force: true });
    throw err;
  } finally {
    closeSync(fd);
  }
  return path;
}

export function releaseLock(path) {
  if (readJsonOr(path, null)?.pid !== process.pid) return;
  try { unlinkSync(path); } catch { /* already gone */ }
}
