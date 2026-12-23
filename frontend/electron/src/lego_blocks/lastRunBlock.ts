// How the last run ended. A run that ends as it should takes its mark away; a mark that is still
// there is judged here. macOS is the witness: it writes a crash report of its own when a program
// crashes, and none when somebody ends it (Force Quit, `kill -9`, a ship). Why: docs/reference/blocks/problems.md
import * as fs from 'fs';
import * as path from 'path';
import type { ProblemRunBlock } from './problemStoreBlock';

/** What macOS wrote about a program that crashed. */
export interface MacCrashBlock { at: Date; why: string }

export type LastRunBlock =
  | { end: 'fine' }
  | { end: 'crashed'; crash: MacCrashBlock }
  /** The Mac went down with the app running, or another build stands in its place. */
  | { end: 'with-the-mac' | 'replaced' }
  /** Ended from outside, or in a way that leaves no trace. */
  | { end: 'stopped' };

const BOOT_SLACK_MS = 2 * 60_000;

export function judgeLastRunBlock(last: ProblemRunBlock | null, now: Pick<ProblemRunBlock, 'bootedAt' | 'build'>, crash: MacCrashBlock | null): LastRunBlock {
  if (!last) return { end: 'fine' };
  if (crash) return { end: 'crashed', crash };
  if (last.isQuitting) return { end: 'fine' };
  if (Math.abs(last.bootedAt - now.bootedAt) > BOOT_SLACK_MS) return { end: 'with-the-mac' };
  if (last.build !== now.build) return { end: 'replaced' };
  return { end: 'stopped' };
}

const HEAD_BYTES = 64 * 1024;
const NEWEST = 60;

/** "2026-12-23 17:15:39.8348 +0530" */
function macTime(text: string | undefined): Date | null {
  const parts = /^(\d{4}-\d\d-\d\d) (\d\d:\d\d:\d\d)\.\d+ ([+-]\d\d)(\d\d)$/.exec(text ?? '');
  return parts ? new Date(`${parts[1]}T${parts[2]}${parts[3]}:${parts[4]}`) : null;
}

/** The crash report macOS wrote about this very run: the same process number, begun at the same time. */
export function findMacCrashBlock(folder: string, run: Pick<ProblemRunBlock, 'pid' | 'startedAt'>): MacCrashBlock | null {
  try {
    const recent = fs.readdirSync(folder).filter(name => name.endsWith('.ips')).flatMap((name) => {
      try {
        const file = path.join(folder, name);
        const { mtimeMs } = fs.lstatSync(file);
        return mtimeMs >= run.startedAt ? [{ file, mtimeMs }] : [];
      } catch { return []; }
    }).sort((a, b) => b.mtimeMs - a.mtimeMs).slice(0, NEWEST);
    for (const { file } of recent) {
      const crash = readMacCrash(file, run);
      if (crash) return crash;
    }
  } catch { /* not readable here, or not a Mac: no witness */ }
  return null;
}

function readMacCrash(file: string, run: Pick<ProblemRunBlock, 'pid' | 'startedAt'>): MacCrashBlock | null {
  try {
    const handle = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
    let head: string;
    try {
      const buffer = Buffer.alloc(HEAD_BYTES);
      head = buffer.toString('utf8', 0, fs.readSync(handle, buffer, 0, HEAD_BYTES, 0));
    } finally { fs.closeSync(handle); }
    // The whole report is large: only its first part is read, so it is no complete JSON
    const word = (name: string) => new RegExp(`"${name}"\\s*:\\s*"([^"]*)"`).exec(head)?.[1];
    if (!/"bug_type"\s*:\s*"309"/.test(head) || Number(/"pid"\s*:\s*(\d+)/.exec(head)?.[1]) !== run.pid) return null;
    const began = macTime(word('procLaunch'));
    if (began && Math.abs(began.getTime() - run.startedAt) > 60_000) return null;
    const signal = word('signal');
    const why = [word('indicator'), word('type'), signal].filter(Boolean).join(', ');
    return { at: macTime(word('captureTime')) ?? new Date(), why: why || 'macOS did not say why' };
  } catch { return null; }
}
