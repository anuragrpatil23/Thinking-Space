// ⚠ SECURITY-CRITICAL — runs programs for the sfresearch sync (approved by Anurag 2026-12-10,
// docs/contracts/SECURITY.md "The sfresearch sync"). Exactly two things run, both fixed:
//   1. labbook's laptop script, `<linked labbook clone>/labbook/laptop.py`, under /usr/bin/python3 -I,
//      with one of five commands (ssh, queue-state, pull, pictures, fetch-big). It fetches the
//      queue-state branch, fast-forwards project clones, and copies pictures and big files from
//      the cluster over ssh. Its git and ssh are the laptop's own; GitHub is reached with the stored
//      token, passed in the environment, never on a command line and never back to the renderer.
//   2. the cluster's transcript copy, `~/.local/bin/cc-minerva-pull-sessions.sh`, with no arguments.
// The renderer names a linked code folder by id and, for pictures and big files, a run folder
// inside it, checked against a pattern. Main finds every path itself: the clones from its own
// list of linked folders, the repo name from each clone's git config. No command, flag, path
// outside a linked folder or URL comes from the renderer. Children run with cwd pinned to the
// vault (SECURITY.md: TCC).

import { execFile } from 'child_process';
import * as fs from 'fs/promises';
import * as os from 'os';
import * as path from 'path';

export type SfresearchSyncOpBlock = 'ssh' | 'queue-state' | 'pull' | 'pictures' | 'fetch-big';

export interface SfresearchSyncRequestBlock {
  op: SfresearchSyncOpBlock;
  /** A linked code folder's id: the clone to pull, or whose pictures or big files to copy. */
  folder?: string;
  /** For pictures (optional) and fetch-big (required): a run folder inside that clone. */
  runFolder?: string;
}

export interface SfresearchSyncFolderBlock {
  id: string;
  path: string;
  /** The GitHub repo name the clone's origin names, e.g. "introspection". */
  repo: string;
}

export interface SfresearchSyncResultBlock {
  ok: boolean;
  /** What laptop.py printed, parsed: its JSON object. */
  result: Record<string, unknown> | null;
  error: string | null;
}

export interface SfresearchTranscriptResultBlock {
  /** 0 copied, 3 the cluster not reachable, 4 the copy failed, 5 another copy is running; -1 it could not run. */
  code: number;
  line: string;
}

const OPS: readonly SfresearchSyncOpBlock[] = ['ssh', 'queue-state', 'pull', 'pictures', 'fetch-big'];
const REPO_NAME = /^[A-Za-z0-9._-]{1,100}$/;
/** experiments/<...>/(runs|jobs)/<name>[/jobs/<name>]: the same shape laptop.py accepts. */
const RUN_FOLDER = /^experiments\/(?:[A-Za-z0-9._ -]+\/)+?(?:runs|jobs)\/[A-Za-z0-9._ -]+(?:\/jobs\/[A-Za-z0-9._ -]+)?$/;
const TIMEOUT_MS: Record<SfresearchSyncOpBlock, number> = {
  ssh: 45_000,
  'queue-state': 120_000,
  pull: 600_000,
  pictures: 1_800_000,
  'fetch-big': 3_600_000,
};
const PYTHON = '/usr/bin/python3';
const TRANSCRIPT_SCRIPT = () => path.join(os.homedir(), '.local', 'bin', 'cc-minerva-pull-sessions.sh');

/** A run folder the renderer named, or null when it isn't one. */
export function checkRunFolderBlock(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 400) return null;
  const clean = value.replace(/^\/+|\/+$/g, '');
  if (clean.split('/').some(part => part === '..' || part === '.' || part === '')) return null;
  return RUN_FOLDER.test(clean) ? clean : null;
}

/**
 * The arguments for laptop.py, from a renderer request and main's own folder list; or an error.
 * Pure, so the rules are tested without Electron.
 */
export function laptopArgsBlock(
  request: unknown,
  labbook: SfresearchSyncFolderBlock,
  folders: SfresearchSyncFolderBlock[],
): { args: string[]; op: SfresearchSyncOpBlock } | { error: string } {
  if (!request || typeof request !== 'object') return { error: 'That sync request is not valid.' };
  const { op, folder, runFolder } = request as Record<string, unknown>;
  if (typeof op !== 'string' || !OPS.includes(op as SfresearchSyncOpBlock)) return { error: 'That sync request is not valid.' };
  const script = path.join(labbook.path, 'labbook', 'laptop.py');
  const kind = op as SfresearchSyncOpBlock;
  if (kind === 'ssh') return { op: kind, args: ['-I', script, 'ssh'] };
  if (kind === 'queue-state') {
    const pairs = folders.filter(f => f.id !== labbook.id && REPO_NAME.test(f.repo)).map(f => `${f.repo}=${f.path}`);
    return { op: kind, args: ['-I', script, 'queue-state', labbook.path, ...pairs] };
  }
  const target = folders.find(f => f.id === folder);
  if (!target || !REPO_NAME.test(target.repo)) return { error: 'That linked folder is no longer set up.' };
  if (kind === 'pull') return { op: kind, args: ['-I', script, 'pull', target.repo, target.path] };
  if (kind === 'pictures') {
    if (runFolder === undefined) return { op: kind, args: ['-I', script, 'pictures', target.repo, target.path] };
    const run = checkRunFolderBlock(runFolder);
    if (!run) return { error: 'That is not a run folder.' };
    return { op: kind, args: ['-I', script, 'pictures', target.repo, target.path, run] };
  }
  const run = checkRunFolderBlock(runFolder);
  if (!run) return { error: 'That is not a run folder.' };
  return { op: kind, args: ['-I', script, 'fetch-big', target.repo, target.path, run] };
}

/** Text with the token taken out, for anything that reaches the renderer. */
export function scrubTokenBlock(text: string, token: string | null): string {
  return token && token.length >= 8 ? text.split(token).join('[token]') : text;
}

function run(file: string, args: string[], options: { cwd: string; env: NodeJS.ProcessEnv; timeout: number }) {
  return new Promise<{ code: number; stdout: string; stderr: string }>((resolve) => {
    execFile(file, args, { ...options, maxBuffer: 64 * 1024 * 1024, windowsHide: true }, (error, stdout, stderr) => {
      const raw = (error as { code?: unknown } | null)?.code;
      const code = error ? (typeof raw === 'number' ? raw : -1) : 0;
      resolve({ code, stdout: String(stdout ?? ''), stderr: String(stderr ?? (error ? error.message : '')) });
    });
  });
}

export function createSfresearchClusterSyncBlock(deps: {
  /** Main's list of linked code folders, with each one's GitHub repo name when its origin names one. */
  codeFolders: () => Promise<SfresearchSyncFolderBlock[]>;
  token: () => Promise<string | null>;
  childCwd: () => string;
}) {
  const inFlight = new Map<string, Promise<unknown>>();
  const once = <T>(key: string, work: () => Promise<T>): Promise<T> => {
    const running = inFlight.get(key) as Promise<T> | undefined;
    if (running) return running;
    const next = work().finally(() => inFlight.delete(key));
    inFlight.set(key, next);
    return next;
  };

  const env = (token: string | null): NodeJS.ProcessEnv => {
    const home = process.env.HOME ?? os.homedir();
    const extra = ['/usr/bin', '/bin', '/usr/local/bin', '/opt/homebrew/bin', path.join(home, '.local', 'bin')];
    return {
      ...process.env,
      PATH: [...extra, process.env.PATH ?? ''].filter(Boolean).join(':'),
      ...(token ? { LABBOOK_GITHUB_TOKEN: token } : {}),
    };
  };

  /** The labbook clone among the linked code folders: origin names repo "labbook" and it holds labbook/laptop.py. */
  async function labbookFolder(folders: SfresearchSyncFolderBlock[]): Promise<SfresearchSyncFolderBlock | null> {
    for (const folder of folders.filter(f => f.repo === 'labbook')) {
      const ok = await fs.stat(path.join(folder.path, 'labbook', 'laptop.py')).then(s => s.isFile()).catch(() => false);
      if (ok) return folder;
    }
    return null;
  }

  return {
    /** The linked clones the sync works on, by id and repo name; never their paths. */
    async folders(): Promise<{ labbook: string | null; repos: Array<{ id: string; repo: string }> }> {
      const folders = await deps.codeFolders();
      const labbook = await labbookFolder(folders);
      return {
        labbook: labbook?.id ?? null,
        repos: folders.filter(f => f.id !== labbook?.id && REPO_NAME.test(f.repo)).map(f => ({ id: f.id, repo: f.repo })),
      };
    },

    async run(request: unknown): Promise<SfresearchSyncResultBlock> {
      const folders = await deps.codeFolders();
      const labbook = await labbookFolder(folders);
      if (!labbook) return { ok: false, result: null, error: 'Link your labbook clone as a Code folder in sfresearch settings.' };
      const built = laptopArgsBlock(request, labbook, folders);
      if ('error' in built) return { ok: false, result: null, error: built.error };
      const key = [built.op, ...(built.op === 'queue-state' || built.op === 'ssh' ? [] : built.args.slice(3))].join(' ');
      return once(key, async () => {
        const token = await deps.token();
        const done = await run(PYTHON, built.args, { cwd: deps.childCwd(), env: env(token), timeout: TIMEOUT_MS[built.op] });
        const stdout = scrubTokenBlock(done.stdout, token);
        try {
          const result = JSON.parse(stdout.trim().split('\n').pop() ?? '') as Record<string, unknown>;
          return { ok: done.code === 0, result, error: done.code === 0 ? null : scrubTokenBlock(done.stderr, token).slice(-400) || `exited ${done.code}` };
        } catch {
          return { ok: false, result: null, error: scrubTokenBlock(done.stderr || stdout, token).slice(-400) || `exited ${done.code}` };
        }
      });
    },

    async transcripts(): Promise<SfresearchTranscriptResultBlock> {
      return once('transcripts', async () => {
        const script = TRANSCRIPT_SCRIPT();
        const ok = await fs.stat(script).then(s => s.isFile()).catch(() => false);
        if (!ok) return { code: -1, line: `${script} is not installed` };
        const done = await run('/bin/bash', [script], { cwd: deps.childCwd(), env: env(null), timeout: 3_600_000 });
        const line = done.stdout.trim().split('\n').pop() || done.stderr.trim().split('\n').pop() || `exited ${done.code}`;
        return { code: done.code, line: line.slice(0, 300) };
      });
    },
  };
}
