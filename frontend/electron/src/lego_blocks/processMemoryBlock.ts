// What each part of the app really holds in memory, and which programs it started: for the Debug panel.
//
// Electron's own number (`workingSetSize`) is not it on a Mac: it counts the shared code of the app once for
// every part, counts room already given back, and leaves out nearly all of what the graphics part holds (it
// said 118 MB where that part held 681, 2026-12-24). `footprint` is macOS's own count, the one Activity Monitor shows.
import { execFile } from 'child_process';
import * as path from 'path';
import { resolveChildCwdBlock } from './childProcessCwdBlock';

export interface PartMemoryBlock { bytes: number; peakBytes: number | null }
export interface StartedProgramBlock { pid: number; name: string; bytes: number; cpuPercent: number }

const UNIT: Record<string, number> = { B: 1, KB: 1024, MB: 1024 ** 2, GB: 1024 ** 3 };
const bytesOf = (count: string, unit: string): number => Math.round(Number(count) * UNIT[unit]);

/** `footprint -p <pid> -p <pid>`: a head for each part, its peak further down. The last head sums them up and names no part. */
export function parseFootprintBlock(text: string): Map<number, PartMemoryBlock> {
  const found = new Map<number, PartMemoryBlock>();
  let at: PartMemoryBlock | null = null;
  for (const line of text.split('\n')) {
    const head = /\[(\d+)\]: .*Footprint: ([\d.]+) (B|KB|MB|GB)/.exec(line);
    if (head) {
      at = { bytes: bytesOf(head[2], head[3]), peakBytes: null };
      found.set(Number(head[1]), at);
    } else if (/^(Shared Cache|Summary Footprint)/.test(line)) at = null;
    const peak = at && /^\s*phys_footprint_peak: ([\d.]+) (B|KB|MB|GB)/.exec(line);
    if (at && peak) at.peakBytes = bytesOf(peak[1], peak[2]);
  }
  return found;
}

/** Everything started by `main` or by what it started, from `ps -axo pid=,ppid=,rss=,%cpu=,comm=`. The name only, never what it was given: that can hold a secret. */
export function parseStartedBlock(text: string, main: number, own: ReadonlySet<number>): StartedProgramBlock[] {
  const rows = text.split('\n').flatMap((line) => {
    const row = /^\s*(\d+)\s+(\d+)\s+(\d+)\s+([\d.]+)\s+(.+)$/.exec(line);
    return row ? [{ pid: Number(row[1]), parent: Number(row[2]), bytes: Number(row[3]) * 1024, cpuPercent: Number(row[4]), name: path.basename(row[5].trim()) }] : [];
  });
  const family = new Set([main]);
  for (let isGrowing = true; isGrowing;) {
    isGrowing = false;
    for (const { pid, parent } of rows) if (!family.has(pid) && family.has(parent)) { family.add(pid); isGrowing = true; }
  }
  // `ps` is the one that is counting.
  return rows.filter(({ pid, name }) => pid !== main && family.has(pid) && !own.has(pid) && name !== 'ps').map(({ pid, name, bytes, cpuPercent }) => ({ pid, name, bytes, cpuPercent }));
}

/** The program's words; '' when it could not run. A part that ended meanwhile makes it complain, and the rest still counts. */
const told = (file: string, args: string[]): Promise<string> => new Promise((resolve) => {
  execFile(file, args, { cwd: resolveChildCwdBlock(), timeout: 4000, maxBuffer: 8 * 1024 * 1024 }, (_error, stdout) => resolve(String(stdout ?? '')));
});

/** Null where there is no such count (not a Mac, or it could not run). */
export async function readPartMemoryBlock(pids: number[]): Promise<Map<number, PartMemoryBlock> | null> {
  if (process.platform !== 'darwin' || pids.length === 0) return null;
  const found = parseFootprintBlock(await told('/usr/bin/footprint', pids.flatMap((pid) => ['-p', String(pid)])));
  return found.size > 0 ? found : null;
}

export async function readStartedProgramsBlock(own: ReadonlySet<number>): Promise<StartedProgramBlock[]> {
  if (process.platform === 'win32') return [];
  return parseStartedBlock(await told('/bin/ps', ['-axo', 'pid=,ppid=,rss=,%cpu=,comm=']), process.pid, own);
}
