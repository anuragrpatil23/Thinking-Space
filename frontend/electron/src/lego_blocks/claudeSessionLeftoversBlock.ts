// What an idle Claude Code session would leave behind if it were closed now:
// files not committed, commits that are nowhere else, a command it still runs;
// and the memory it holds. It only looks. The words for it, and what counts as
// finished, are the page's. See docs/contracts/SECURITY.md.

import * as fs from 'fs/promises';
import * as path from 'path';

export interface ClaudeSessionLeftoversBlock {
  /** Files not committed; null when that could not be found out. Zero in a folder without a repository. */
  unsavedFiles: number | null;
  /** Commits neither on the main branch nor on that of the session that started it; null when that could not be found out. */
  unmergedCommits: number | null;
  /** A command it started still runs. */
  isRunning: boolean;
  /** Of it and all it started; null when not known. */
  memoryMb: number | null;
}

/** Runs git in a folder; rejects when git does. */
export type RunGitBlock = (folder: string, args: string[]) => Promise<string>;

const MAINS = ['refs/heads/main', 'refs/heads/master', 'refs/remotes/origin/main', 'refs/remotes/origin/master'];
const BRANCH = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;
const countOf = (listed: string): number => listed.split('\0').filter(Boolean).length;

/** The repository a folder is in, and those inside it that it ignores: git says nothing of what is unsaved there. Not the worktrees that lie in it: each is another session's. */
export async function claudeSessionRepositoriesBlock(folder: string, git: RunGitBlock): Promise<string[]> {
  const top = (await git(folder, ['rev-parse', '--show-toplevel'])).trim();
  const ignored = (await git(top, ['ls-files', '--others', '--ignored', '--exclude-standard', '--directory', '-z'])).split('\0');
  const inside = await Promise.all(ignored
    .filter(entry => entry.endsWith('/') && !entry.startsWith('.claude/worktrees/') && !/(?:^|\/)node_modules\/$/.test(entry))
    .map(async entry => (await fs.lstat(path.join(top, entry, '.git')).then(() => [path.join(top, entry)], () => []))));
  return [top, ...inside.flat()];
}

async function unmergedIn(folder: string, git: RunGitBlock, startedBy: string | null): Promise<number | null> {
  const own = (await git(folder, ['symbolic-ref', '-q', 'HEAD']).catch(() => '')).trim();
  const asked = [...MAINS, ...(startedBy && BRANCH.test(startedBy) ? [`refs/heads/${startedBy}`].filter(ref => ref !== own) : [])];
  const there = (await git(folder, ['for-each-ref', '--format=%(refname)', ...asked])).split('\n').filter(ref => asked.includes(ref));
  if (there.length === 0) return null;
  const count = Number((await git(folder, ['rev-list', '--count', 'HEAD', '--not', ...there, '--'])).trim());
  return Number.isInteger(count) ? count : null;
}

const sum = (counts: Array<number | null>): number | null =>
  counts.reduce((all, count) => (all === null || count === null ? null : all + count), 0);

/** Only git's own word for it: any other failure is not knowing. */
const isNoRepository = (error: unknown): boolean => /not a git repository/i.test(error instanceof Error ? error.message : String(error));

const unsavedIn = (repository: string, git: RunGitBlock): Promise<number | null> =>
  git(repository, ['status', '--porcelain', '--no-renames', '-z']).then(countOf, () => null);

/** Deleted, as a finished worker does with its worktree: the nearest folder above it is still in a repository. Above a disk that is not there no repository stands, and that is not knowing. */
async function isRemoved(folder: string, git: RunGitBlock): Promise<boolean> {
  let at = folder;
  for (;;) {
    const code = await fs.lstat(at).then(() => 'there', (error: NodeJS.ErrnoException) => error.code);
    if (code === 'there') break;
    if (code !== 'ENOENT' || path.dirname(at) === at) return false;
    at = path.dirname(at);
  }
  return at !== folder && git(at, ['rev-parse', '--show-toplevel']).then(() => true, () => false);
}

/** `startedBy`: the session that started it, whose branch bears its name. `onProblem`: git failed at the commits, which is not the same as having no main branch. */
export async function claudeSessionFilesLeftBlock(folder: string, startedBy: string | null, git: RunGitBlock, onProblem: () => void = () => undefined): Promise<Pick<ClaudeSessionLeftoversBlock, 'unsavedFiles' | 'unmergedCommits'>> {
  let repositories: string[];
  try {
    repositories = await claudeSessionRepositoriesBlock(folder, git);
  } catch (error) {
    return isNoRepository(error) || await isRemoved(folder, git) ? { unsavedFiles: 0, unmergedCommits: 0 } : { unsavedFiles: null, unmergedCommits: null };
  }
  const each = await Promise.all(repositories.map(async repository => ({
    unsaved: await unsavedIn(repository, git),
    unmerged: await unmergedIn(repository, git, startedBy).catch(() => { onProblem(); return null; }),
  })));
  return { unsavedFiles: sum(each.map(({ unsaved }) => unsaved)), unmergedCommits: sum(each.map(({ unmerged }) => unmerged)) };
}

/** Files not committed, alone: what the person is told before one closes, so nothing else is looked up. Null when that could not be found out. */
export async function claudeSessionUnsavedFilesBlock(folder: string, git: RunGitBlock): Promise<number | null> {
  try {
    const repositories = await claudeSessionRepositoriesBlock(folder, git);
    return sum(await Promise.all(repositories.map(repository => unsavedIn(repository, git))));
  } catch (error) {
    return isNoRepository(error) || await isRemoved(folder, git) ? 0 : null;
  }
}

/** `listed`: what `ps -axo pid=,ppid=,rss=` says. The memory of a process and of all that came from it, in MB. */
export function memoryOfTreeBlock(listed: string, pid: number): number | null {
  const children = new Map<number, number[]>();
  const kilobytes = new Map<number, number>();
  for (const line of listed.split('\n')) {
    const [own, parent, rss] = line.trim().split(/\s+/).map(Number);
    if (!Number.isInteger(own) || !Number.isInteger(rss)) continue;
    kilobytes.set(own, rss);
    children.set(parent, [...(children.get(parent) ?? []), own]);
  }
  if (!kilobytes.has(pid)) return null;
  const seen = new Set<number>();
  const todo = [pid];
  for (let at = todo.pop(); at !== undefined; at = todo.pop()) {
    if (seen.has(at)) continue;
    seen.add(at);
    todo.push(...(children.get(at) ?? []));
  }
  return Math.round([...seen].reduce((all, each) => all + (kilobytes.get(each) ?? 0), 0) / 1024);
}
