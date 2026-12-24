// The files of the error log, in one folder of this Mac's log folder: `errors-<day>.txt`, a line for each
// different error with how often it came; `crash-<time>-<kind>.txt`, one for each thing that stopped; and
// `last-run.json`, by which the next start knows how this one ended. No Electron here, so tests run it.
// Why each choice: docs/reference/blocks/problems.md. What may be written: problemTextBlock.ts.
import * as fs from 'fs';
import * as path from 'path';
import { problemTextBlock } from './problemTextBlock';

export const KEEP_DAYS_BLOCK = 14;
export const KEEP_BYTES_BLOCK = 10 * 1024 * 1024;
const DAY_FILE_CHARS = 2 * 1024 * 1024;
const DIFFERENT_ERRORS = 500;
const REPORTS_A_RUN = 10;
const RUN_FILE = 'last-run.json';
/** How the last run ended, when nothing was wrong, and that the app was heavy (problemsBlock.ts, heavyWatchBlock.ts). It stands in the file and is not counted. */
const NO_ERROR_LINE = /^\S+ {2}\S+ {2}(?:main {2}The last run|\S+ {2}Heavy for \d+ minutes:) .*Not an error\./;
/** Only these names are ever read again or removed. */
const OWN = /^(?:errors-(\d{4}-\d\d-\d\d)|crash-(\d{4}-\d\d-\d\d)-\d{6}-(?:page|helper|app|stopped)(?:-\d+)?)\.txt(?:\.\d+\.tmp)?$/;

export type CrashKindBlock = 'page' | 'helper' | 'app' | 'stopped';
export interface ProblemBlock { name: string; kind: CrashKindBlock | 'errors'; at: string; title: string; text: string }
export interface ProblemRunBlock {
  pid: number;
  /** When the program began, in ms. */
  startedAt: number;
  /** When this Mac was started, in ms. */
  bootedAt: number;
  version: string;
  /** Which build it is: another one means the app was replaced. */
  build: string;
  isQuitting?: boolean;
  memoryMb?: number;
  /** A report the person was not told of yet. */
  untold?: 'app' | 'page';
}

const two = (value: number) => String(value).padStart(2, '0');
const dayOf = (date: Date) => `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
const clockOf = (date: Date) => `${two(date.getHours())}:${two(date.getMinutes())}:${two(date.getSeconds())}`;

/** The folder, made for this person alone. Null when something else stands in its place. */
function ownFolder(folder: string): boolean {
  try {
    fs.mkdirSync(folder, { recursive: true, mode: 0o700 });
    const found = fs.lstatSync(folder);
    if (!found.isDirectory()) return false;
    if ((found.mode & 0o077) !== 0) fs.chmodSync(folder, 0o700);
    return true;
  } catch { return false; }
}

/** The files this feature made, oldest first. A link is none of them, whatever its name. */
function ownFiles(folder: string): Array<{ name: string; day: string; size: number }> {
  return fs.readdirSync(folder).flatMap((name) => {
    const match = OWN.exec(name);
    if (!match) return [];
    try {
      const found = fs.lstatSync(path.join(folder, name));
      return found.isFile() ? [{ name, day: match[1] ?? match[2], size: found.size }] : [];
    } catch { return []; }
  }).sort((a, b) => (sortKey(a.name) < sortKey(b.name) ? -1 : 1));
}
/** By its time. A day's errors go on until its end, so they stand after its crashes. */
const sortKey = (name: string) => (name.startsWith('errors-') ? `${name.slice(7, 17)}-~` : name.slice(6).replace('.txt', ''));

export function cleanProblemFolderBlock(folder: string, now: Date): void {
  const oldest = dayOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() - KEEP_DAYS_BLOCK));
  let left = ownFiles(folder).filter(({ name, day }) => {
    if (day >= oldest && !name.endsWith('.tmp')) return true;
    try { fs.unlinkSync(path.join(folder, name)); } catch { /* the next start tries again */ }
    return false;
  });
  let size = left.reduce((sum, file) => sum + file.size, 0);
  while (size > KEEP_BYTES_BLOCK && left.length > 0) {
    const [first, ...rest] = left;
    try { fs.unlinkSync(path.join(folder, first.name)); } catch { /* the next start tries again */ }
    size -= first.size;
    left = rest;
  }
}

/** Reads one of our own files and never through a link. */
function readOwn(file: string, limit: number): string {
  try {
    const handle = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
    try {
      const buffer = Buffer.alloc(Math.min(limit, fs.fstatSync(handle).size));
      return buffer.toString('utf8', 0, fs.readSync(handle, buffer, 0, buffer.length, 0));
    } finally { fs.closeSync(handle); }
  } catch { return ''; }
}

export interface NotedErrorBlock {
  message: string;
  stack?: string;
  page?: string;
  /** Where in the program, for one that brings no stack. */
  place?: string;
  /** Who said it: one uncaught error is said by the console and told by the page. */
  from: 'console' | 'page' | 'main';
}
interface Entry { at: Date; last: Date; count: number; page: string; message: string; stack: string; place: string; from: NotedErrorBlock['from'] | null }

export function createProblemStoreBlock({ folder, version, now = () => new Date() }: { folder: string; version: string; now?: () => Date }) {
  const isReady = ownFolder(folder);
  let day = '';
  /** What earlier runs of the day wrote. It stays as it is. */
  let earlier = '';
  let entries = new Map<string, Entry>();
  let missed = 0;
  let written = 0;
  let failures = 0;
  let reports = 0;
  let turn = 0;
  const fileOf = (name: string) => path.join(folder, name);

  const openDay = (date: Date) => {
    if (dayOf(date) === day) return;
    if (day) writeDay();
    day = dayOf(date);
    entries = new Map();
    missed = 0;
    written = 0;
    earlier = readOwn(fileOf(`errors-${day}.txt`), DAY_FILE_CHARS);
  };
  const lineOf = ({ at, last, count, page, message, stack, place }: Entry) => {
    const often = count > 1 ? `  (${count} times, last ${clockOf(last)})` : '';
    const where = stack || (place && `at ${place}`);
    return `${clockOf(at)}  ${version}  ${page || 'main'}  ${message}${often}\n${where ? `${where.split('\n').map(line => `    ${line.trim()}`).join('\n')}\n` : ''}`;
  };
  const dayText = () => {
    let text = earlier;
    let left = 0;
    for (const entry of entries.values()) {
      const line = lineOf(entry);
      if (text.length + line.length > DAY_FILE_CHARS) left += 1; else text += line;
    }
    return missed + left > 0 ? `${text}(${missed + left} more were not written: too many in one day)\n` : text;
  };
  /** Whole and under another name first, so a stop in the middle loses nothing; `wx` follows no link. */
  const put = (name: string, text: string) => {
    if (!isReady || failures > 2) return;
    turn += 1;
    const half = fileOf(`${name}.${process.pid}${turn}.tmp`);
    try {
      fs.writeFileSync(half, text, { flag: 'wx', mode: 0o600 });
      fs.renameSync(half, fileOf(name));
      failures = 0;
    } catch {
      failures += 1; // said to nobody: an error about the error log would be logged
      try { fs.unlinkSync(half); } catch { /* was never made */ }
    }
  };
  const count = () => missed + [...entries.values()].reduce((sum, entry) => sum + entry.count, 0);
  const writeDay = () => {
    const seen = count();
    if (seen === 0 || seen === written) return;
    written = seen;
    put(`errors-${day}.txt`, dayText());
  };

  return {
    /** Keeps an error in memory. True when it is a new one, false when it only counts up. */
    note({ page = '', message, stack = '', place = '', from }: NotedErrorBlock): boolean {
      const at = now();
      openDay(at);
      const key = message.slice(0, 500).replace(/^Uncaught (?:\(in promise\) )?/, '').replace(/^\w*(?:Error|Exception): /, '');
      const known = entries.get(key);
      const stackText = () => problemTextBlock(stack, 4000, true).split('\n').slice(0, 20).join('\n');
      if (known) {
        // Said by the console and told by the page in the same moment is one error, not two
        const isEcho = known.from !== null && known.from !== from && at.getTime() - known.last.getTime() < 1000;
        const isMore = !known.stack && Boolean(stack);
        if (isMore) known.stack = stackText();
        if (isEcho) known.from = null;
        else Object.assign(known, { count: known.count + 1, last: at, from });
        if (isMore) written = -1;
        return isMore;
      }
      if (entries.size >= DIFFERENT_ERRORS) { missed += 1; return false; }
      entries.set(key, { at, last: at, count: 1, from, page, place: problemTextBlock(place, 200), message: problemTextBlock(message, 1500) || 'An error that said nothing', stack: stackText() });
      return true;
    },
    writeDay,
    /** The end of the log as it stands. */
    lastLines(lines: number): string[] {
      openDay(now());
      const names = ownFiles(folder).map(({ name }) => name).filter(name => name.startsWith('errors-') && name.endsWith('.txt') && name !== `errors-${day}.txt`);
      const found = dayText().split('\n').filter(Boolean);
      const before = found.length < lines && names.length > 0 ? readOwn(fileOf(names[names.length - 1]), DAY_FILE_CHARS).split('\n').filter(Boolean) : [];
      return [...before, ...found].slice(-lines);
    },
    /** Something stopped. Its name, or null when it was not written. */
    report(kind: CrashKindBlock, at: Date, title: string, facts: Array<[string, string]>): string | null {
      if (!isReady || reports >= REPORTS_A_RUN) return null;
      reports += 1;
      writeDay();
      const tail = this.lastLines(50);
      const text = [title, '', `When: ${dayOf(at)} ${clockOf(at)}`, ...facts.map(([name, value]) => `${name}: ${problemTextBlock(value, 400)}`), '', tail.length ? 'The last lines of the error log:' : 'The error log was empty.', ...tail, ''].join('\n');
      const stem = `crash-${dayOf(at)}-${clockOf(at).replace(/:/g, '')}-${kind}`;
      const taken = new Set(ownFiles(folder).map(({ name }) => name));
      let name = `${stem}.txt`;
      for (let next = 2; taken.has(name); next += 1) name = `${stem}-${next}.txt`;
      put(name, text);
      return name;
    },
    readRun(): ProblemRunBlock | null {
      try {
        const run = JSON.parse(readOwn(fileOf(RUN_FILE), 10_000)) as ProblemRunBlock;
        return Number.isInteger(run.pid) && Number.isFinite(run.startedAt) && Number.isFinite(run.bootedAt) ? run : null;
      } catch { return null; }
    },
    writeRun(run: ProblemRunBlock): void { put(RUN_FILE, JSON.stringify(run)); },
    /** This run ended as it should. */
    endRun(): void { try { fs.unlinkSync(fileOf(RUN_FILE)); } catch { /* there was none */ } },
    clean(): void { if (isReady) try { cleanProblemFolderBlock(folder, now()); } catch { /* the next start tries again */ } },
    /** The latest, newest first, for Settings. */
    latest(most: number): ProblemBlock[] {
      if (!isReady) return [];
      try {
        // A day's crashes stand before its errors: they are what the person was told of
        const order = ({ name, day: on }: { name: string; day: string }) => `${on} ${name.startsWith('errors-') ? '0' : sortKey(name)}`;
        return ownFiles(folder).filter(({ name }) => name.endsWith('.txt')).sort((a, b) => (order(a) < order(b) ? 1 : -1)).slice(0, most).flatMap(({ name, day: on }): ProblemBlock[] => {
          const crash = /^crash-\d{4}-\d\d-\d\d-(\d\d)(\d\d)(\d\d)-([a-z]+)/.exec(name);
          const whole = readOwn(fileOf(name), DAY_FILE_CHARS);
          if (crash) return [{ name, kind: crash[4] as CrashKindBlock, at: `${on}T${crash[1]}:${crash[2]}:${crash[3]}`, title: whole.split('\n')[0], text: whole.slice(0, 12_000) }];
          const lines = whole.split('\n').filter(line => /^\d\d:/.test(line) && !NO_ERROR_LINE.test(line));
          // A day on which the app was only replaced or the Mac restarted had no errors
          if (lines.length === 0) return [];
          return [{ name, kind: 'errors' as const, at: `${on}T${lines[lines.length - 1]?.slice(0, 8) ?? '00:00:00'}`, title: `${lines.length} ${lines.length === 1 ? 'error' : 'errors'}`, text: whole.slice(-12_000) }];
        });
      } catch { return []; }
    },
  };
}
export type ProblemStoreBlock = ReturnType<typeof createProblemStoreBlock>;
