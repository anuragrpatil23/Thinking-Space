// ⚠ SECURITY-CRITICAL: the one place the app ends a Claude Code session.
//
// One session, that main found itself and the person has just said yes to. It is
// asked to end as Claude Code expects it (SIGTERM, or `claude stop` for one in
// the background), never forced. Its conversation stays on disk, and resumes.
//
// Then its tab, only if nothing is left in it but the shell it was typed into:
// that shell is ended and the empty tab closed. With anything else still running
// there after some seconds the tab stays. See docs/contracts/SECURITY.md.

/** What ends: found by claudeSessionTabsBlock.ts, never named by a page. */
export interface EndedClaudeSessionBlock {
  record: { pid: number; began: string | null; isBackground: boolean; jobId: string | null };
  /** The terminal it was moved to the background from, when that still shows it. */
  host: { pid: number; began: string | null } | null;
  tty: string | null;
}

export interface EndClaudeSessionDepsBlock {
  isAlive: (pid: number) => boolean;
  /** Sends SIGTERM (a session) or SIGHUP (an idle shell). */
  askToEnd: (pid: number, signal: 'SIGTERM' | 'SIGHUP') => void;
  /** `claude stop <job>` */
  stopInBackground: (jobId: string) => Promise<void>;
  run: (program: string, args: string[]) => Promise<string>;
  closeTab: (tty: string) => Promise<string>;
  /** How long what a session had started may take to end; a test says less. */
  helpersEndWithinMs?: number;
}

const END_WITHIN_MS = 15_000;
/** What a session started for itself (its MCP servers, `caffeinate`) ends a moment after it. */
const HELPERS_END_WITHIN_MS = 10_000;
const SHELL_ENDS_WITHIN_MS = 3_000;
const LOOK_EVERY_MS = 100;
/** What an idle shell in iTerm is made of; gitstatusd draws a prompt, and `sleep` is its timer. */
const IDLE = /^(?:login|-?(?:zsh|bash|sh|fish)|gitstatusd\S*|sleep)$/;

export const isIdleProgramBlock = (name: string): boolean => IDLE.test(name);

const words = (text: string | null): string => (text ?? '').trim().split(/\s+/).join(' ');

async function until(isDone: () => Promise<boolean> | boolean, within: number): Promise<boolean> {
  for (const end = Date.now() + within; ;) {
    if (await isDone()) return true;
    if (Date.now() >= end) return false;
    await new Promise(resolve => setTimeout(resolve, LOOK_EVERY_MS));
  }
}

/** The process that wrote the record: after a restart its number can be any program's. */
export async function isStillClaudeSessionBlock(it: { pid: number; began: string | null }, { run }: Pick<EndClaudeSessionDepsBlock, 'run'>): Promise<boolean> {
  if (it.pid <= 1 || !it.began) return false;
  const said = await run('/usr/bin/env', ['TZ=UTC', 'LC_ALL=C', '/bin/ps', '-o', 'lstart=', '-p', String(it.pid)]).catch(() => '');
  return words(said) === words(it.began);
}

async function onTerminal(tty: string, { run }: Pick<EndClaudeSessionDepsBlock, 'run'>): Promise<Array<{ pid: number; name: string }>> {
  // That terminal's alone: with many programs open the whole list takes half a second or more, and this is asked
  // several times. `ps` fails when none is left there, as when it could not look: only the whole list says that none is.
  const listed = await run('/bin/ps', ['-o', 'pid=,tty=,comm=', '-t', tty.replace('/dev/', '')]).catch(() => run('/bin/ps', ['-axo', 'pid=,tty=,comm=']));
  return listed.split('\n').flatMap((line) => {
    const found = /^\s*(\d+)\s+(\S+)\s+(.*?)\s*$/.exec(line);
    return found && `/dev/${found[2]}` === tty ? [{ pid: Number(found[1]), name: found[3].split('/').pop() ?? '' }] : [];
  });
}

/** Ends the idle shell on a terminal and closes its tab; false, with nothing done, when something else runs there. */
export async function closeEmptyTabBlock(tty: string, deps: Pick<EndClaudeSessionDepsBlock, 'askToEnd' | 'run' | 'closeTab' | 'helpersEndWithinMs'>): Promise<boolean> {
  // A tab opened with a command ends by itself, a moment after its session.
  let left: Awaited<ReturnType<typeof onTerminal>> = [];
  const isIdle = async () => { left = await onTerminal(tty, deps); return left.every(({ name }) => isIdleProgramBlock(name)); };
  if (!(await until(isIdle, deps.helpersEndWithinMs ?? HELPERS_END_WITHIN_MS))) return false;
  // `login` belongs to root and ends with its shell.
  for (const { pid, name } of left) if (name !== 'login') { try { deps.askToEnd(pid, 'SIGHUP'); } catch { /* gone already */ } }
  if (!(await until(async () => (await onTerminal(tty, deps)).length === 0, SHELL_ENDS_WITHIN_MS))) return false;
  // "none": it closed itself.
  return ['closed', 'none'].includes(await deps.closeTab(tty));
}

export async function endClaudeSessionBlock({ record, host, tty }: EndedClaudeSessionBlock, deps: EndClaudeSessionDepsBlock): Promise<'stored' | 'tab-stays' | 'still-open' | 'not-it'> {
  if (!(await isStillClaudeSessionBlock(record, deps))) return 'not-it';
  if (record.isBackground) {
    if (!record.jobId) return 'not-it';
    await deps.stopInBackground(record.jobId);
  } else deps.askToEnd(record.pid, 'SIGTERM');
  if (!(await until(() => !deps.isAlive(record.pid), END_WITHIN_MS))) return 'still-open';
  if (!tty) return 'stored';
  // From here it has ended, whatever becomes of its tab.
  try {
    if (host && await isStillClaudeSessionBlock(host, deps)) {
      deps.askToEnd(host.pid, 'SIGTERM');
      if (!(await until(() => !deps.isAlive(host.pid), END_WITHIN_MS))) return 'tab-stays';
    }
    return await closeEmptyTabBlock(tty, deps) ? 'stored' : 'tab-stays';
  } catch {
    return 'tab-stays';
  }
}
