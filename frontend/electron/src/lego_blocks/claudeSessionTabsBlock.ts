// ⚠ SECURITY-CRITICAL: the one place the app drives the person's terminal.
//
// Four things and no other: say which Claude Code sessions are open on this Mac
// (and what the idle ones would leave behind, claudeSessionLeftoversBlock.ts, and
// which tabs ended ones left, leftTerminalTabsBlock.ts), bring one on screen in iTerm, open a new one that the person has just said yes
// to, and end one idle session that they have just said yes to storing
// (claudeSessionEndBlock.ts). See docs/contracts/SECURITY.md.
//
// To go to one, the caller passes a session id and nothing else. Folder, terminal, name and
// command are looked up here, in Claude Code's own files, and each is checked
// before use. A tab is selected, or a new one is opened that resumes the
// session. What a new one starts with is made in claudeSessionStartBlock.ts, not
// by a page. Nothing is ever typed into a tab or read from one, and no tab is
// closed but the empty one of a session that was stored.
//
// The AppleScripts are fixed texts that take their values as arguments, so no
// value becomes script. The one shell line runs from a file made here, in which
// every value is quoted.

import * as fs from 'fs/promises';
import * as os from 'os';
import * as path from 'path';
import { displayNameBlock } from './appIdentityBlock';
import { closeEmptyTabBlock, endClaudeSessionBlock, type EndClaudeSessionDepsBlock } from './claudeSessionEndBlock';
import { claudeSessionFilesLeftBlock, claudeSessionUnsavedFilesBlock, memoryOfTreeBlock, type ClaudeSessionLeftoversBlock, type RunGitBlock } from './claudeSessionLeftoversBlock';
import { createLeftTerminalTabsBlock, type LeftTabChoiceBlock, type LeftTerminalTabBlock } from './leftTerminalTabsBlock';

export interface OpenClaudeSessionBlock {
  id: string;
  name: string;
  /** False when Claude Code made the name up from the folder; it says nothing then. */
  isNamed: boolean;
  folder: string;
  /** The repository this folder is a git worktree of; null when it is none. */
  worktreeOf: string | null;
  /** Null when Claude Code does not say, or says something this does not know. */
  state: 'busy' | 'waiting' | 'quiet' | null;
  /** What it is stuck on, in Claude Code's words ("permission prompt"). */
  waitingFor: string | null;
  /** Since when it is in that state. */
  since: string | null;
  /** When the usage limit resets that stopped it in the middle of its work; null when none did, or it has gone on since. */
  limitResetsAt: string | null;
  /** Until when what it knows is still kept, so that going on costs little; null when it is at work, or not known. */
  warmUntil: string | null;
  /** It runs without a tab of its own. */
  isBackground: boolean;
  /** The ids it had before it was moved to the background, where a tab still says so. */
  was: string[];
}

/** What `show` did: its tab was brought forward, or a new one was opened for it. */
export type ClaudeSessionShownBlock = 'went-to-tab' | 'opened-tab';
/** It ended; `tab-stays` when something else runs in its tab, or iTerm did not close it. */
export type ClaudeSessionStoredBlock = 'stored' | 'tab-stays';
/** What the person is asked about before one is stored. */
export interface ClaudeSessionStoringBlock { id: string; name: string; unsavedFiles: number | null }
export type ClaudeSessionTabsAnswerBlock<T> = { ok: true; value: T } | { ok: false; message: string };

export interface ClaudeSessionTabsDepsBlock {
  /** The folder with a `<pid>.json` for each open session. */
  sessionsDir: string;
  /** The folder with a folder of transcripts for each place Claude Code ran in. */
  transcriptsDir: () => string;
  /** Where the file a new tab runs is written: a folder of this app's own, with a plain path. */
  launchDir: string;
  /** When the limit resets that cut off the work in this transcript, in ms; null when none did. */
  limitStopIn: (transcript: string) => Promise<number | null>;
  /** Until when what the session of this transcript last sent is kept, in ms; null when not known. */
  warmUntilIn?: (transcript: string) => Promise<number | null>;
  isAlive: (pid: number) => boolean;
  /** Run a program without a shell; rejects with what it wrote to stderr. */
  run: (program: string, args: string[], stdin?: string) => Promise<string>;
  /** Runs git in a folder, changing nothing there. */
  git?: RunGitBlock;
  homeFolder?: string;
  /** Asks a process to end, and runs Claude Code's own command to stop one in the background. Without them none can be stored. */
  ending?: Pick<EndClaudeSessionDepsBlock, 'askToEnd' | 'stopInBackground' | 'helpersEndWithinMs'>;
  now?: () => number;
}

class Problem extends Error {}
const TAB_GONE = 'That tab is not there any more, or something else runs in it now.';

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const JOB = /^[0-9a-f]{8}$/;
const TTY = /^ttys?\d{1,5}$/;
const MODEL = /^claude-[a-z0-9.-]{1,60}(?:\[1m\])?$/;
/** Not among them: the mode that asks nothing. A session that ran so is resumed asking. */
const MODES = new Set(['default', 'acceptEdits', 'plan', 'auto']);
const PLAIN_PATH = /^[A-Za-z0-9_./-]+$/;
// eslint-disable-next-line no-control-regex -- control characters are what it looks for
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/;
const MAX_RECORD = 64 * 1024;
const READ_HEAD = 1024 * 1024;
const READ_TAIL = 1024 * 1024;
const READ_STARTER = 256 * 1024;
/** A session just opened takes a moment to say it is open; a second click must not start it twice. */
const OPENING_MS = 30_000;
const LOOKED_AT_ONCE = 3;

const isLine = (value: unknown, limit: number): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= limit && !CONTROL.test(value);

interface OpenRecord extends Omit<OpenClaudeSessionBlock, 'worktreeOf' | 'limitResetsAt' | 'warmUntil' | 'was'> {
  pid: number;
  /** When its process began, as `ps` says it in UTC: a number alone can be another program's by now. */
  began: string | null;
  jobId: string | null;
  /** Idle, with a command it started still running. */
  isRunning: boolean;
  /** This terminal was turned over to background sessions: it shows one of those, not its own. */
  isHost: boolean;
  /** The background session it became, when it is a host. */
  becameJob: string | null;
}

/** One of Claude Code's own files, which it documents nowhere: whatever is not as expected is left out. */
function readRecord(text: string, pid: number): OpenRecord | null {
  let data: Record<string, unknown>;
  try { data = JSON.parse(text) as Record<string, unknown>; } catch { return null; }
  if (!data || typeof data !== 'object' || data.pid !== pid) return null;
  const { sessionId, cwd, name, kind, status, waitingFor, statusUpdatedAt, jobId, parkedJobId, nameSource, procStart } = data;
  if (typeof sessionId !== 'string' || !UUID.test(sessionId)) return null;
  if (!isLine(cwd, 4096) || !path.isAbsolute(cwd)) return null;
  if (kind !== 'interactive' && kind !== 'bg') return null;
  const state = status === 'busy' || status === 'waiting' ? status : status === 'idle' || status === 'shell' ? 'quiet' : null;
  const hasName = isLine(name, 200);
  return {
    id: sessionId,
    name: hasName ? name : path.basename(cwd),
    isNamed: hasName && nameSource !== 'derived',
    folder: cwd,
    state,
    waitingFor: state === 'waiting' && isLine(waitingFor, 100) ? waitingFor : null,
    since: typeof statusUpdatedAt === 'number' && statusUpdatedAt > 0 && statusUpdatedAt < 8.64e15 ? new Date(statusUpdatedAt).toISOString() : null,
    isBackground: kind === 'bg',
    pid,
    began: isLine(procStart, 60) ? procStart : null,
    jobId: typeof jobId === 'string' && JOB.test(jobId) ? jobId : null,
    isRunning: status === 'shell',
    isHost: kind === 'interactive' && typeof parkedJobId === 'string',
    becameJob: typeof parkedJobId === 'string' && JOB.test(parkedJobId) ? parkedJobId : null,
  };
}

// ── what iTerm is asked, with every value an argument ──
//
// A window is always named by its id. AppleScript keeps `w` in
// `repeat with w in windows` as "window 2", and looks that up again at every
// use. iTerm lists its windows front to back, so selecting one, taking one out
// of the Dock or a click by the person makes "window 2" another window, and
// everything read or selected through it after that is in the wrong one. Tabs
// and sessions keep their places inside a window, so there a number is safe.
//
// Every "of" in a loop is a question to iTerm. So a window is asked once for the
// terminals of all its tabs, not once for each: with 47 tabs that is a third of the time.

/** The titles of the tabs on these terminals, as `tty<TAB>title` lines. Titles only, never what a tab shows. */
const TITLES = `on run argv
  set out to ""
  set gap to character id 9
  if application "iTerm" is not running then return out
  tell application "iTerm"
    set ids to id of windows
    repeat with i from 1 to count of ids
      set w to item i of ids
      set found to tty of sessions of tabs of window id w
      repeat with t from 1 to count of found
        repeat with s from 1 to count of item t of found
          set here to item s of item t of found
          if argv contains here then set out to out & here & gap & (name of session s of tab t of window id w) & linefeed
        end repeat
      end repeat
    end repeat
  end tell
  return out
end run`;

/**
 * Bring the tab on one terminal forward, out of the Dock too. First it is
 * found, with nothing selected; then it is selected from the inside out, the
 * window last. "shown" is what iTerm says afterwards, not what was asked of it.
 */
const SELECT = `on run argv
  set asked to item 1 of argv
  set atWindow to missing value
  if application "iTerm" is not running then return "none"
  tell application "iTerm"
    set ids to id of windows
    repeat with i from 1 to count of ids
      set w to item i of ids
      set found to tty of sessions of tabs of window id w
      repeat with t from 1 to count of found
        repeat with s from 1 to count of item t of found
          if item s of item t of found is asked then
            set atWindow to w
            set atTab to t
            set atSession to s
          end if
        end repeat
      end repeat
    end repeat
    if atWindow is missing value then return "none"
    repeat 2 times
      if miniaturized of window id atWindow then set miniaturized of window id atWindow to false
      select session atSession of tab atTab of window id atWindow
      select tab atTab of window id atWindow
      select window id atWindow
      activate
      if tty of current session of current window is asked then return "shown"
      delay 0.3
    end repeat
  end tell
  return "missed"
end run`;

/** Run a command in a new tab: beside the first of the given terminals that is found, else in a window of its own. Never in whichever window is in front: that one is about something else. */
const OPEN = `on run argv
  set cmd to item 1 of argv
  set target to missing value
  tell application "iTerm"
    set ids to id of windows
    repeat with i from 1 to count of ids
      set w to item i of ids
      if target is missing value then
        set found to tty of sessions of tabs of window id w
        repeat with t from 1 to count of found
          repeat with s from 1 to count of item t of found
            if argv contains (item s of item t of found) then set target to w
          end repeat
        end repeat
      end if
    end repeat
    if target is missing value then
      create window with default profile command cmd
    else
      tell window id target to create tab with default profile command cmd
      select window id target
    end if
    activate
  end tell
end run`;

/** Close the tab (or the pane) on one terminal. Used only once nothing runs there any more, so iTerm has nothing to ask about. */
const CLOSE = `on run argv
  set asked to item 1 of argv
  if application "iTerm" is not running then return "none"
  tell application "iTerm"
    set ids to id of windows
    repeat with i from 1 to count of ids
      set w to item i of ids
      set found to tty of sessions of tabs of window id w
      repeat with t from 1 to count of found
        repeat with s from 1 to count of item t of found
          if item s of item t of found is asked then
            close session s of tab t of window id w
            return "closed"
          end if
        end repeat
      end repeat
    end repeat
  end tell
  return "none"
end run`;

const refused = () => `macOS does not let ${displayNameBlock()} control iTerm. Switch it on in System Settings, under Privacy & Security, Automation.`;

/** iTerm's answer in plain words; null when asking again can help (a tab closed while it was looking). */
function plainFailure(error: unknown): string | null {
  const said = error instanceof Error ? error.message : String(error);
  if (/-1743|not authori[sz]ed/i.test(said)) return refused();
  if (/-10814|-2741|can.t get application|where is/i.test(said)) return 'iTerm is not installed on this Mac.';
  if (/timed? ?out|-1712|SIGTERM/i.test(said)) return 'iTerm did not answer. Look whether it, or macOS, is asking you something.';
  return null;
}

/** For a shell, where nothing inside single quotes means anything but itself. */
const quoted = (value: string): string => `'${value.replace(/'/g, `'\\''`)}'`;

/** "✳ lit-data-5c (claude)" → "lit-data-5c" */
const titleName = (title: string): string => title.replace(/ \([^()]*\)$/, '').replace(/^[^\p{L}\p{N}\s] /u, '').trim();

interface ClosedSession { folder: string; name: string | null; model: string | null; mode: string | null }

export function createClaudeSessionTabsBlock(deps: ClaudeSessionTabsDepsBlock) {
  const now = deps.now ?? Date.now;
  const opening = new Map<string, number>();
  /** Being stored: not to be opened again until it has ended. */
  const ending = new Set<string>();
  /** By folder. What a folder is a worktree of does not change while a session runs in it. */
  const worktrees = new Map<string, Promise<string | null>>();

  /** In a worktree `.git` is a file that says where the repository is, so git need not be run. */
  async function findWorktreeOf(folder: string): Promise<string | null> {
    for (let at = folder; ; at = path.dirname(at)) {
      const git = path.join(at, '.git');
      const stat = await fs.lstat(git).catch(() => null);
      if (stat) {
        if (!stat.isFile() || stat.size > 8192) return null;
        const repository = /^gitdir: (\/.+)\/\.git\/worktrees\/[^/\n]+\n?$/.exec(await fs.readFile(git, 'utf8').catch(() => ''))?.[1];
        return isLine(repository, 4096) ? repository : null;
      }
      if (path.dirname(at) === at) return null;
    }
  }

  function worktreeOf(folder: string): Promise<string | null> {
    const known = worktrees.get(folder) ?? findWorktreeOf(folder);
    worktrees.set(folder, known);
    return known;
  }

  /** By session. Where a transcript lies does not change once it is there. */
  const transcripts = new Map<string, string>();
  async function transcriptOf(id: string): Promise<string | null> {
    const known = transcripts.get(id);
    if (known) return known;
    const root = deps.transcriptsDir();
    for (const home of await fs.readdir(root).catch(() => [])) {
      const file = path.join(root, home, `${id}.jsonl`);
      if ((await fs.lstat(file).catch(() => null))?.isFile()) { transcripts.set(id, file); return file; }
    }
    return null;
  }

  /** Only of a quiet one: a session at work, or with a question, was not stopped. */
  async function limitResetsAt({ id, state }: OpenRecord): Promise<string | null> {
    const transcript = state === 'quiet' ? await transcriptOf(id) : null;
    const resets = transcript ? await deps.limitStopIn(transcript) : null;
    return resets === null ? null : new Date(resets).toISOString();
  }

  async function warmUntil({ id, state }: OpenRecord): Promise<string | null> {
    const transcript = state === 'quiet' ? await transcriptOf(id) : null;
    const until = transcript ? await deps.warmUntilIn?.(transcript) ?? null : null;
    return until === null ? null : new Date(until).toISOString();
  }

  /** The session that started this one: the first words it was given say so (sessionAuthorshipBlock.ts). */
  const starters = new Map<string, string | null>();
  async function startedBy(id: string): Promise<string | null> {
    const known = starters.get(id);
    if (known !== undefined) return known;
    const file = await transcriptOf(id);
    if (!file) return null;
    const handle = await fs.open(file, 'r');
    try {
      const { buffer, bytesRead } = await handle.read(Buffer.alloc(READ_STARTER), 0, READ_STARTER, 0);
      const found = /"\[spawned-by:\s*([^\]\\"]{1,100}?)\s+via\s/.exec(buffer.toString('utf8', 0, bytesRead))?.[1] ?? null;
      starters.set(id, found);
      return found;
    } finally {
      await handle.close();
    }
  }

  async function leftoversOf(record: OpenRecord, listed: string, git: RunGitBlock): Promise<ClaudeSessionLeftoversBlock> {
    const files = await claudeSessionFilesLeftBlock(record.folder, await startedBy(record.id).catch(() => null), git);
    return { ...files, isRunning: record.isRunning, memoryMb: memoryOfTreeBlock(listed, record.pid) };
  }

  async function openRecords(): Promise<OpenRecord[]> {
    // By name: a `.key` file sits beside each record, and those are never read.
    const files = (await fs.readdir(deps.sessionsDir).catch(() => [])).filter(file => /^\d{1,10}\.json$/.test(file));
    const records = await Promise.all(files.map(async (file) => {
      const pid = Number.parseInt(file, 10);
      const full = path.join(deps.sessionsDir, file);
      try {
        const stat = await fs.lstat(full);
        if (!stat.isFile() || stat.size > MAX_RECORD || !deps.isAlive(pid)) return null;
        return readRecord(await fs.readFile(full, 'utf8'), pid);
      } catch { return null; }
    }));
    return records.filter(record => record !== null);
  }

  async function iterm(script: string, args: string[]): Promise<string> {
    for (let attempt = 1; ; attempt += 1) {
      try {
        // Pinned to run the text on stdin; the rest are arguments of its `on run argv`.
        return (await deps.run('/usr/bin/osascript', ['-', ...args], script)).trim();
      } catch (error) {
        const plain = plainFailure(error);
        // Opening and closing are not tried twice: the first try may have done it.
        if (plain || attempt === 3 || script === OPEN || script === CLOSE) throw new Problem(plain ?? 'iTerm could not do that. Try again in a moment.');
        await new Promise(resolve => setTimeout(resolve, 300));
      }
    }
  }

  /** What runs in terminals; with `pids`, of those alone, which is quick where the whole list is not. */
  async function processes(pids?: number[]): Promise<Array<{ pid: number; tty: string; args: string }>> {
    const all = () => deps.run('/bin/ps', ['-axo', 'pid=,tty=,args=']);
    const listed = await (pids ? deps.run('/bin/ps', ['-o', 'pid=,tty=,args=', '-p', pids.join(',')]).catch(all) : all());
    return listed.split('\n').flatMap((line) => {
      const found = /^\s*(\d+)\s+(\S+)\s+(.*)$/.exec(line);
      return found && TTY.test(found[2]) ? [{ pid: Number(found[1]), tty: `/dev/${found[2]}`, args: found[3] }] : [];
    });
  }

  async function runInNewTab(command: string, beside: string[]): Promise<void> {
    // From a file and not typed into the tab: a key pressed while it opens would land in the typed text.
    await fs.mkdir(deps.launchDir, { recursive: true, mode: 0o700 });
    const folder = await fs.mkdtemp(path.join(deps.launchDir, 'tab-'));
    const file = path.join(folder, 'run');
    if (!PLAIN_PATH.test(file)) throw new Problem('A new tab could not be prepared.');
    await fs.writeFile(file, `rm -rf ${quoted(folder)}\n${command}\n`, { mode: 0o600 });
    try {
      // The person's own login shell, so that `claude` is found; without its "update now?", which would hold the tab up.
      await iterm(OPEN, [`/usr/bin/env DISABLE_AUTO_UPDATE=true /bin/zsh -li ${file}`, ...beside]);
    } catch (error) {
      await fs.rm(folder, { recursive: true, force: true });
      throw error;
    }
  }

  /** A background session runs in no tab, but one can be showing it: a terminal attached to it, or one turned over to background sessions whose title has its name. */
  async function tabShowing(record: OpenRecord, all: OpenRecord[], running: Array<{ pid: number; tty: string; args: string }>): Promise<string | null> {
    const attached = running.find(({ args }) => new RegExp(`(?:^|/)claude attach ${record.jobId}(?:\\s|$)`).test(args));
    if (attached) return attached.tty;
    const hosts = all.filter(entry => entry.isHost).flatMap(entry => running.find(({ pid }) => pid === entry.pid)?.tty ?? []);
    if (hosts.length === 0) return null;
    const showing = (await iterm(TITLES, hosts)).split('\n').map(line => line.split('\t')).filter(([, title]) => title && titleName(title) === record.name);
    // Two tabs with that name: which of them it is cannot be told, so neither is taken for it.
    return showing.length === 1 ? showing[0][0] : null;
  }

  /** What a transcript says of the session that wrote it: the folder it must be resumed in, and how it was started. */
  async function closedSession(id: string): Promise<ClosedSession> {
    const root = deps.transcriptsDir();
    const homes = await fs.readdir(root, { withFileTypes: true }).catch(() => []);
    for (const home of homes) {
      if (!home.isDirectory()) continue;
      const file = path.join(root, home.name, `${id}.jsonl`);
      const stat = await fs.lstat(file).catch(() => null);
      if (!stat?.isFile()) continue;
      const handle = await fs.open(file, 'r');
      try {
        const part = async (from: number, length: number) => {
          const buffer = Buffer.alloc(Math.min(length, stat.size - from));
          const { bytesRead } = await handle.read(buffer, 0, buffer.length, from);
          return buffer.toString('utf8', 0, bytesRead).split('\n').flatMap((line): Array<Record<string, unknown>> => {
            // A line cut off at either end of the part does not parse.
            try { const entry: unknown = JSON.parse(line); return entry && typeof entry === 'object' ? [entry as Record<string, unknown>] : []; } catch { return []; }
          });
        };
        const head = await part(0, READ_HEAD);
        const tail = await part(Math.max(0, stat.size - READ_TAIL), READ_TAIL);
        // Claude Code resumes a session only in the folder it began in, which its transcript's folder is named after.
        const folders = [...new Set([...head, ...tail].map(entry => entry.cwd))].filter((cwd): cwd is string => isLine(cwd, 4096) && path.isAbsolute(cwd));
        const folder = folders.find(cwd => cwd.replace(/[^A-Za-z0-9]/g, '-') === home.name);
        if (!folder) throw new Problem('Where that session ran is not known, so it cannot be resumed.');
        if (!(await fs.stat(folder).catch(() => null))?.isDirectory()) throw new Problem(`The folder it ran in is gone: ${folder}`);
        const last = (read: (entry: Record<string, unknown>) => unknown, ok: (value: string) => boolean): string | null => {
          const found = [...head, ...tail].map(read).filter((value): value is string => typeof value === 'string' && ok(value));
          return found[found.length - 1] ?? null;
        };
        return {
          folder,
          // A name that starts with a dash would be read as an option.
          name: last(entry => (entry.type === 'custom-title' ? entry.customTitle : undefined), value => isLine(value, 200) && !value.startsWith('-')),
          model: last(entry => (entry.type === 'assistant' ? (entry.message as { model?: unknown } | undefined)?.model : undefined), value => MODEL.test(value)),
          mode: last(entry => (entry.type === 'permission-mode' ? entry.permissionMode : undefined), value => MODES.has(value)),
        };
      } finally {
        await handle.close();
      }
    }
    throw new Problem('That session is not on this Mac any more.');
  }

  /**
   * Where a conversation went on. Moved to the background it gets a new id, and
   * a line at the end of the old one says which; resuming the old one would
   * bring back a copy that stopped there. Something said in the old one after
   * that line means the person went on there, and then it is itself. The new one
   * can be left with nothing said in it: then there is only the old one to resume.
   */
  async function latestOf(id: string, all: OpenRecord[]): Promise<string> {
    const passed = new Set([id]);
    let spoken = id;
    for (let at = id; ;) {
      const file = await transcriptOf(at);
      if (!file) return spoken;
      const { size } = await fs.stat(file);
      const handle = await fs.open(file, 'r');
      let next: string | null = null;
      // One that is open, or longer than what is read of it here, is no empty one.
      let isSpoken = size > READ_TAIL || all.some(record => record.id === at);
      try {
        const buffer = Buffer.alloc(Math.min(READ_TAIL, size));
        const { bytesRead } = await handle.read(buffer, 0, buffer.length, size - buffer.length);
        for (const line of buffer.toString('utf8', 0, bytesRead).split('\n')) {
          let entry: Record<string, unknown> | null;
          try { entry = JSON.parse(line) as Record<string, unknown> | null; } catch { continue; }
          if (entry?.type === 'user' || entry?.type === 'assistant') { next = null; isSpoken = true; }
          else if (entry?.type === 'continued-in') next = typeof entry.continuedInSessionId === 'string' && UUID.test(entry.continuedInSessionId) ? entry.continuedInSessionId : null;
        }
      } finally {
        await handle.close();
      }
      if (isSpoken) spoken = at;
      if (!next || passed.has(next) || !(await transcriptOf(next))) return spoken;
      passed.add(next);
      at = next;
    }
  }

  /** The open session of this id, if it can be stored or closed; else a plain sentence that says why not. One that is only closed need not be fit to open again. */
  async function storable(id: unknown, all: OpenRecord[], isClosing: boolean): Promise<OpenRecord> {
    if (typeof id !== 'string' || !UUID.test(id)) throw new Problem('That session is not valid.');
    const record = all.find(entry => entry.id === id && !entry.isHost);
    if (!record) throw new Problem('That session is not open any more.');
    if (ending.has(id)) throw new Problem('That session is closing already.');
    if (record.state === 'busy') throw new Problem('It is at work. Wait until it is done.');
    if (record.state === 'waiting') throw new Problem('It waits for an answer from you. Answer it first.');
    if (record.state !== 'quiet') throw new Problem('Whether it is at work is not known, so it was left open.');
    if (record.isRunning) throw new Problem('Something it started is still running, and would end with it. Stop that first.');
    if (isClosing) return record;
    if (!(await transcriptOf(id))) throw new Problem('Nothing was said in it yet, so there is nothing to store.');
    // Read as it will be to open it again: one that could not be is not ended.
    await closedSession(id);
    return record;
  }

  async function showOpen(record: OpenRecord, all: OpenRecord[]): Promise<ClaudeSessionShownBlock> {
    // Which tab shows one in the background is found among all of them.
    const running = await processes(record.isBackground ? undefined : [record.pid]);
    const tty = record.isBackground ? await tabShowing(record, all, running) : running.find(({ pid }) => pid === record.pid)?.tty ?? null;
    const said = tty ? await iterm(SELECT, [tty]) : 'none';
    if (said === 'shown') return 'went-to-tab';
    if (said === 'missed') throw new Problem('That session is open in an iTerm tab, but iTerm did not go to it. Try again, or look for it there.');
    // Never a second copy of a session that is open somewhere else.
    if (!record.isBackground) throw new Problem('That session is open, but not in an iTerm tab.');
    if (!record.jobId) throw new Problem('That session runs in the background, and how to open it is not known.');
    await runInNewTab(`cd ${quoted(record.folder)} && claude attach ${record.jobId}`, await terminalsNear(record.folder, record.name, all));
    return 'opened-tab';
  }

  async function resume(id: string, all: OpenRecord[]): Promise<ClaudeSessionShownBlock> {
    const { folder, name, model, mode } = await closedSession(id);
    const words = ['claude', '--resume', id];
    if (name) words.push('-n', quoted(name));
    if (model) words.push('--model', quoted(model));
    if (mode) words.push('--permission-mode', mode);
    await runInNewTab(`cd ${quoted(folder)} && ${words.join(' ')}`, await terminalsNear(folder, name, all));
    return 'opened-tab';
  }

  /** Beside the sessions of its own kind in that repository, in whichever worktree (workers have a window of their own), else beside the tabs that ended ones left there. None: it gets a new window. */
  async function terminalsNear(folder: string, name: string | null, all: OpenRecord[]): Promise<string[]> {
    const isWorker = (value: string | null) => value?.startsWith('w-') ?? false;
    const homeOf = async (of: string) => await worktreeOf(of) ?? of;
    const home = await homeOf(folder);
    const alike = all.filter(entry => !entry.isBackground && isWorker(entry.name) === isWorker(name));
    const homes = await Promise.all(alike.map(entry => homeOf(entry.folder)));
    const near = alike.filter((_, index) => homes[index] === home);
    const running = near.length > 0 ? await processes(near.map(({ pid }) => pid)) : [];
    const open = near.flatMap(entry => running.find(({ pid }) => pid === entry.pid)?.tty ?? []);
    if (open.length > 0) return open;
    // Where to open is a nicety: not finding out must not keep it from opening.
    const ended = (await left.find().catch(() => [])).filter(tab => isWorker(tab.title) === isWorker(name));
    const endedHomes = await Promise.all(ended.map(tab => homeOf(tab.folder)));
    return ended.filter((_, index) => endedHomes[index] === home).map(tab => tab.tty);
  }

  const left = createLeftTerminalTabsBlock({ run: deps.run, iterm, transcriptsDir: deps.transcriptsDir, homeFolder: deps.homeFolder ?? os.homedir() });

  async function leftTab(id: unknown) {
    const tab = await left.one(id);
    if (!tab) throw new Problem(TAB_GONE);
    return tab;
  }

  async function answer<T>(work: () => Promise<T>): Promise<ClaudeSessionTabsAnswerBlock<T>> {
    try {
      return { ok: true, value: await work() };
    } catch (error) {
      return { ok: false, message: error instanceof Problem ? error.message : 'That could not be done. Try again in a moment.' };
    }
  }

  return {
    /** The sessions open on this Mac, without their terminals or processes. */
    list: () => answer(async (): Promise<OpenClaudeSessionBlock[]> => {
      const all = await openRecords();
      return Promise.all(all.filter(record => !record.isHost).map(async (record) => {
        const { id, name, isNamed, folder, state, waitingFor, since, isBackground } = record;
        const [repository, resets, warm] = await Promise.all([worktreeOf(folder), limitResetsAt(record), warmUntil(record)]);
        const was = isBackground && record.jobId ? all.filter(entry => entry.becameJob === record.jobId).map(entry => entry.id) : [];
        return { id, name, isNamed, folder, worktreeOf: repository, state, waitingFor, since, limitResetsAt: resets, warmUntil: warm, isBackground, was };
      }));
    }),

    /** The iTerm tabs where a session has ended and only an idle shell is left. */
    leftTabs: () => answer((): Promise<LeftTerminalTabBlock[]> => left.list()),

    /** Bring one of those on screen, by iTerm's id of it. Nothing is typed there. */
    showLeftTab: (id: unknown) => answer(async (): Promise<ClaudeSessionShownBlock> => {
      if (await iterm(SELECT, [(await leftTab(id)).tty]) !== 'shown') throw new Problem(TAB_GONE);
      return 'went-to-tab';
    }),

    /** The conversations one of those can have held: of its folder, by title and time. */
    leftTabChoices: (id: unknown) => answer((): Promise<LeftTabChoiceBlock[]> => left.choices(id)),

    /** What the person is asked about before it is closed. */
    leftTab: (id: unknown) => answer(async () => { const { title, folder, place } = await leftTab(id); return { title, folder, place }; }),

    /** Not a door for a page: the person has said yes to this one. It is looked at once more, its idle shell ended, and the empty tab closed. */
    closeLeftTab: (id: unknown) => answer(async (): Promise<'closed'> => {
      if (!deps.ending) throw new Problem('A tab cannot be closed here.');
      const { tty } = await leftTab(id);
      if (!(await closeEmptyTabBlock(tty, { ...deps.ending, run: deps.run, closeTab: at => iterm(CLOSE, [at]), helpersEndWithinMs: 0 }))) throw new Problem('It could not be closed: something else may run in it now. Look at the tab.');
      return 'closed';
    }),

    /** Of each idle one, by its id: what it would leave behind if it were closed, and the memory it holds. A few at a time, for the disk's sake. */
    leftovers: () => answer(async (): Promise<Record<string, ClaudeSessionLeftoversBlock>> => {
      const { git } = deps;
      if (!git) throw new Problem('What the sessions left cannot be seen here.');
      const waiting = (await openRecords()).filter(record => record.state === 'quiet' && !record.isHost);
      const listed = waiting.length > 0 ? await deps.run('/bin/ps', ['-axo', 'pid=,ppid=,rss=']).catch(() => '') : '';
      const found: Record<string, ClaudeSessionLeftoversBlock> = {};
      await Promise.all(Array.from({ length: LOOKED_AT_ONCE }, async () => {
        for (let record = waiting.shift(); record; record = waiting.shift()) found[record.id] = await leftoversOf(record, listed, git);
      }));
      return found;
    }),

    /** Bring a session on screen in iTerm: its tab when it is open, a new tab that resumes it when it is not. */
    show: (asked: unknown) => answer(async (): Promise<ClaudeSessionShownBlock> => {
      if (typeof asked !== 'string' || !UUID.test(asked)) throw new Problem('That session is not valid.');
      const all = await openRecords();
      const became = all.find(record => record.id === asked && record.isHost)?.becameJob;
      const id = all.some(record => record.id === asked && !record.isHost) ? asked
        : all.find(record => became && record.jobId === became)?.id ?? await latestOf(asked, all);
      if (all.some(record => record.id === id && record.isHost)) throw new Problem('That session was moved to the background. Look for it under its name among the open ones.');
      if (ending.has(id)) throw new Problem('That session is still closing. Try again in a moment.');
      const open = all.find(record => record.id === id);
      if (!open && now() - (opening.get(id) ?? 0) < OPENING_MS) throw new Problem('That session is opening. Give it a moment.');
      opening.set(id, now());
      try {
        const shown = open ? await showOpen(open, all) : await resume(id, all);
        if (shown === 'went-to-tab') opening.delete(id);
        return shown;
      } catch (error) {
        opening.delete(id);
        throw error;
      }
    }),

    /** Whether an open session can be stored, and what the person should know before they say yes. Changes nothing. */
    storing: (id: unknown, isClosing = false) => answer(async (): Promise<ClaudeSessionStoringBlock> => {
      const record = await storable(id, await openRecords(), isClosing);
      return { id: record.id, name: record.name, unsavedFiles: deps.git ? await claudeSessionUnsavedFilesBlock(record.folder, deps.git) : null };
    }),

    /** Not a door for a page: the person has said yes to this one. It is looked at once more, ended, and its empty tab closed. */
    store: (id: string, isClosing = false) => answer(async (): Promise<ClaudeSessionStoredBlock> => {
      if (!deps.ending) throw new Problem('A session cannot be closed here.');
      const all = await openRecords();
      const record = await storable(id, all, isClosing);
      ending.add(id);
      try {
        const running = await processes(record.isBackground ? undefined : [record.pid]);
        const tty = record.isBackground ? await tabShowing(record, all, running) : running.find(({ pid }) => pid === record.pid)?.tty ?? null;
        const host = record.isBackground && tty ? all.find(entry => entry.isHost && entry.becameJob === record.jobId && running.some(line => line.pid === entry.pid && line.tty === tty)) ?? null : null;
        const said = await endClaudeSessionBlock({ record, host, tty }, { ...deps.ending, isAlive: deps.isAlive, run: deps.run, closeTab: at => iterm(CLOSE, [at]) });
        if (said === 'still-open') throw new Problem('It was asked to close and has not yet. Nothing more was done to it; look at its tab.');
        if (said === 'not-it') throw new Problem('It changed while it was looked at, so it was left open. Try again.');
        opening.delete(id);
        return said;
      } finally {
        ending.delete(id);
      }
    }),

    /** The open session of a name, or null: starting it again would make two that answer to one name. */
    named: async (name: string): Promise<string | null> => (await openRecords()).find(record => !record.isHost && record.name === name)?.id ?? null,

    /** Not a door for a page: `plan` is made by claudeSessionStartBlock.ts and the person has said yes to it. Model and permission mode are their own defaults. */
    start: (plan: { name: string; folder: string; words: string }) => answer(async (): Promise<ClaudeSessionShownBlock> => {
      if (!isLine(plan.name, 200) || !/^[a-z0-9]/.test(plan.name) || !isLine(plan.words, 2000) || !isLine(plan.folder, 4096)) throw new Problem('That session could not be started.');
      if (now() - (opening.get(plan.name) ?? 0) < OPENING_MS) throw new Problem('That session is opening. Give it a moment.');
      opening.set(plan.name, now());
      try {
        await runInNewTab(`cd ${quoted(plan.folder)} && claude -n ${quoted(plan.name)} ${quoted(plan.words)}`, await terminalsNear(plan.folder, plan.name, await openRecords()));
        return 'opened-tab';
      } catch (error) {
        opening.delete(plan.name);
        throw error;
      }
    }),
  };
}
