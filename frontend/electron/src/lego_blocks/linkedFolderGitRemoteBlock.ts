import { promises as fs } from 'fs';
import path from 'path';
import { parseGithubRepoBlock } from './githubRepoTreeBlock';

// The GitHub repo a linked code folder was cloned from, so the same repo can be
// read from GitHub where the folder cannot be reached, without anyone typing it.
//
// Two fixed files of the folder's own .git are read, by main and never on a
// renderer's say-so: `config` for the origin's address and
// `refs/remotes/origin/HEAD` for the default branch. Only an owner, a repo name
// and a branch name leave this file. An address can carry a password
// (https://user:token@github.com/…), so the address itself is never returned.
// No git is run.

export interface LinkedFolderGitRemoteBlock {
  owner: string;
  repo: string;
  branch: string;
}

const BRANCH = /^(?!\/)(?!.*\/\/)(?!.*\.\.)[\w./-]{1,200}$/;
const MAX_CONFIG_BYTES = 256 * 1024;

/** The origin's github.com repo in a git config file's text, or null. */
export function githubOriginInGitConfigBlock(config: string): { owner: string; repo: string } | null {
  let inOrigin = false;
  for (const raw of config.split(/\r?\n/)) {
    const line = raw.trim();
    if (line.startsWith('[')) {
      inOrigin = /^\[remote\s+"origin"\]$/.test(line);
      continue;
    }
    if (!inOrigin) continue;
    const match = /^url\s*=\s*(\S+)$/.exec(line);
    if (!match) continue;
    const address = match[1];
    const found = /^(?:git@github\.com:|ssh:\/\/git@github\.com\/|https:\/\/(?:[^@/\s]+@)?github\.com\/)([^/\s]+\/[^/\s]+?)\/?$/i.exec(address);
    return found ? parseGithubRepoBlock(found[1]) : null;
  }
  return null;
}

/** The default branch in `refs/remotes/origin/HEAD`'s text (`ref: refs/remotes/origin/main`), or null. */
export function defaultBranchInOriginHeadBlock(head: string): string | null {
  const match = /^ref:\s*refs\/remotes\/origin\/(\S+)\s*$/.exec(head.trim());
  return match && BRANCH.test(match[1]) ? match[1] : null;
}

/** The folder's GitHub origin and default branch, or null when it is not a clone of a github.com repo. */
export async function readLinkedFolderGitRemoteBlock(folder: string): Promise<LinkedFolderGitRemoteBlock | null> {
  try {
    const git = path.join(await fs.realpath(folder), '.git');
    // A worktree or submodule keeps a file here, pointing elsewhere. It is not followed.
    if (!(await fs.lstat(git)).isDirectory()) return null;
    const config = path.join(git, 'config');
    const stat = await fs.lstat(config);
    if (!stat.isFile() || stat.size > MAX_CONFIG_BYTES) return null;
    const origin = githubOriginInGitConfigBlock(await fs.readFile(config, 'utf8'));
    if (!origin) return null;
    const head = await fs.readFile(path.join(git, 'refs', 'remotes', 'origin', 'HEAD'), 'utf8').catch(() => '');
    return { ...origin, branch: defaultBranchInOriginHeadBlock(head) ?? 'main' };
  } catch {
    return null;
  }
}
