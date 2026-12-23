// The Claude Code sessions open on this Mac, as Claude Code writes them down in
// `~/.claude/sessions/<pid>.json`, and what runs in the terminals. It only looks.
// Shared by the app (claudeSessionTabsBlock.ts) and `thinkspc sessions`
// (scripts/agent/sessionsTools.ts). See docs/contracts/SECURITY.md.

import * as fs from 'fs/promises';
import * as path from 'path';

/** Said to the person as it is; any other error is not. */
export class ClaudeSessionProblemBlock extends Error {}

export type RunProgramBlock = (program: string, args: string[], stdin?: string) => Promise<string>;

export const SESSION_ID_BLOCK = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const JOB = /^[0-9a-f]{8}$/;
const TTY = /^ttys?\d{1,5}$/;
// eslint-disable-next-line no-control-regex -- control characters are what it looks for
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/;
const MAX_RECORD = 64 * 1024;

/** One line of plain text, not longer than this. */
export const isLineBlock = (value: unknown, limit: number): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= limit && !CONTROL.test(value);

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

export interface OpenClaudeRecordBlock extends Omit<OpenClaudeSessionBlock, 'worktreeOf' | 'limitResetsAt' | 'warmUntil' | 'was'> {
  pid: number;
  /** When its process began, as `ps` says it in UTC: a number alone can be another program's by now. */
  began: string | null;
  jobId: string | null;
  /** Claude Code's own word for its state, and whether it says a name. */
  status: string | null;
  hasName: boolean;
  /** Idle, with a command it started still running. */
  isRunning: boolean;
  /** This terminal was turned over to background sessions: it shows one of those, not its own. */
  isHost: boolean;
  /** The background session it became, when it is a host. */
  becameJob: string | null;
}

/** One of Claude Code's own files, which it documents nowhere: whatever is not as expected is left out. */
function readRecord(text: string, pid: number): OpenClaudeRecordBlock | null {
  let data: Record<string, unknown>;
  try { data = JSON.parse(text) as Record<string, unknown>; } catch { return null; }
  if (!data || typeof data !== 'object' || data.pid !== pid) return null;
  const { sessionId, cwd, name, kind, status, waitingFor, statusUpdatedAt, jobId, parkedJobId, nameSource, procStart } = data;
  if (typeof sessionId !== 'string' || !SESSION_ID_BLOCK.test(sessionId)) return null;
  if (!isLineBlock(cwd, 4096) || !path.isAbsolute(cwd)) return null;
  if (kind !== 'interactive' && kind !== 'bg') return null;
  const state = status === 'busy' || status === 'waiting' ? status : status === 'idle' || status === 'shell' ? 'quiet' : null;
  const hasName = isLineBlock(name, 200);
  return {
    id: sessionId,
    name: hasName ? name : path.basename(cwd),
    isNamed: hasName && nameSource !== 'derived',
    folder: cwd,
    state,
    waitingFor: state === 'waiting' && isLineBlock(waitingFor, 100) ? waitingFor : null,
    since: typeof statusUpdatedAt === 'number' && statusUpdatedAt > 0 && statusUpdatedAt < 8.64e15 ? new Date(statusUpdatedAt).toISOString() : null,
    isBackground: kind === 'bg',
    pid,
    began: isLineBlock(procStart, 60) ? procStart : null,
    jobId: typeof jobId === 'string' && JOB.test(jobId) ? jobId : null,
    status: isLineBlock(status, 60) ? status : null,
    hasName,
    isRunning: status === 'shell',
    isHost: kind === 'interactive' && typeof parkedJobId === 'string',
    becameJob: typeof parkedJobId === 'string' && JOB.test(parkedJobId) ? parkedJobId : null,
  };
}

/** In a worktree `.git` is a file that says where the repository is, so git need not be run. */
export async function worktreeOfBlock(folder: string): Promise<string | null> {
  for (let at = folder; ; at = path.dirname(at)) {
    const git = path.join(at, '.git');
    const stat = await fs.lstat(git).catch(() => null);
    if (stat) {
      if (!stat.isFile() || stat.size > 8192) return null;
      const repository = /^gitdir: (\/.+)\/\.git\/worktrees\/[^/\n]+\n?$/.exec(await fs.readFile(git, 'utf8').catch(() => ''))?.[1];
      return isLineBlock(repository, 4096) ? repository : null;
    }
    if (path.dirname(at) === at) return null;
  }
}

/** Every session whose process is there, hosts of background ones too. */
export async function openClaudeRecordsBlock({ sessionsDir, isAlive }: { sessionsDir: string; isAlive: (pid: number) => boolean }): Promise<OpenClaudeRecordBlock[]> {
  // By name: a `.key` file sits beside each record, and those are never read.
  const files = (await fs.readdir(sessionsDir).catch(() => [])).filter(file => /^\d{1,10}\.json$/.test(file));
  const records = await Promise.all(files.map(async (file) => {
    const pid = Number.parseInt(file, 10);
    const full = path.join(sessionsDir, file);
    try {
      const stat = await fs.lstat(full);
      if (!stat.isFile() || stat.size > MAX_RECORD || !isAlive(pid)) return null;
      return readRecord(await fs.readFile(full, 'utf8'), pid);
    } catch { return null; }
  }));
  return records.filter(record => record !== null);
}

/** What runs in terminals; with `pids`, of those alone, which is quick where the whole list is not. */
export async function terminalProcessesBlock(run: RunProgramBlock, pids?: number[]): Promise<Array<{ pid: number; tty: string; args: string }>> {
  const all = () => run('/bin/ps', ['-axo', 'pid=,tty=,args=']);
  const listed = await (pids ? run('/bin/ps', ['-o', 'pid=,tty=,args=', '-p', pids.join(',')]).catch(all) : all());
  return listed.split('\n').flatMap((line) => {
    const found = /^\s*(\d+)\s+(\S+)\s+(.*)$/.exec(line);
    return found && TTY.test(found[2]) ? [{ pid: Number(found[1]), tty: `/dev/${found[2]}`, args: found[3] }] : [];
  });
}
