import { execFile } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { appendLinesSyncBlock } from './appendLinesBlock';

import { AI_USAGE_LOG_DIR_BLOCK } from './aiUsagePathsBlock';
import { resolveChildCwdBlock } from './childProcessCwdBlock';
import { parseClaudeUsageTextBlock, type ClaudeUsageTextReadingBlock } from './claudeUsageTextBlock';

/**
 * Plan usage from Claude Code itself, for people who never open a terminal.
 *
 * The status line is the cheap source, but only a terminal session runs it:
 * the desktop app draws its own screen and never calls the `statusLine`
 * command (checked on 2.1.335: a `claude-desktop` session left no snapshot).
 * So someone who works only in the app would see meters that never move.
 *
 * `claude -p "/usage"` answers instead. It is a local command — no model call,
 * no tokens, nothing spent — and Claude Code fetches the numbers with its own
 * login, the same way we ask `codex app-server` rather than reading a token.
 * The desktop app ships its own copy of Claude Code, so this works with no CLI
 * installed.
 *
 * The run must leave no trace in the AI-activity record: a transcript under
 * `~/.claude/projects` or a SessionEnd hook mirroring it into the vault would
 * surface as a session the person never had. `--no-session-persistence` and
 * `disableAllHooks` stop both; `--strict-mcp-config` skips starting MCP servers
 * that a meter read has no use for. (`--bare` would be simpler but never reads
 * the OAuth login, so it cannot see a subscription.)
 */

const CLAUDE_USAGE_TIMEOUT_MS_BLOCK = 20_000;

/** One run a minute at most, however often the card refreshes. */
const CLAUDE_USAGE_MIN_INTERVAL_MS_BLOCK = 60_000;

export const CLAUDE_USAGE_ARGS_BLOCK = [
  '-p',
  '/usage',
  '--output-format',
  'json',
  '--no-session-persistence',
  '--strict-mcp-config',
  // Not the vault's: a `.claude/commands/usage.md` there would run in place of the real `/usage`.
  // (`--disable-slash-commands` would take `/usage` away too.)
  '--setting-sources',
  'user',
  '--settings',
  JSON.stringify({ disableAllHooks: true }),
];

function compareVersionsDescBlock(a: string, b: string): number {
  const pa = a.split('.').map((n) => Number(n) || 0);
  const pb = b.split('.').map((n) => Number(n) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i += 1) {
    const diff = (pb[i] ?? 0) - (pa[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

/**
 * The newest Claude Code the desktop app has installed for itself:
 * `<root>/<version>/<build>/claude.app/Contents/MacOS/claude`.
 */
export function findDesktopClaudeCodeBinaryBlock(root: string): string | null {
  let versions: string[];
  try {
    versions = fs.readdirSync(root).sort(compareVersionsDescBlock);
  } catch {
    return null;
  }
  for (const version of versions) {
    let builds: string[];
    try {
      builds = fs.readdirSync(path.join(root, version));
    } catch {
      continue;
    }
    for (const build of builds) {
      const candidate = path.join(root, version, build, 'claude.app', 'Contents', 'MacOS', 'claude');
      if (fs.existsSync(candidate)) return candidate;
    }
  }
  return null;
}

/**
 * Where Claude Code lives on this machine, or null when it is nowhere.
 *
 * A Finder-launched app inherits no shell PATH, so the usual install roots are
 * checked by name, then the copy the Claude desktop app keeps for its Code tab.
 * The order keeps a person's own CLI first: it is the one they update.
 */
export function resolveClaudeCodeBinaryBlock(home: string = os.homedir()): string | null {
  const candidates = [
    '/opt/homebrew/bin/claude',
    path.join(home, '.local', 'bin', 'claude'),
    '/usr/local/bin/claude',
    path.join(home, '.claude', 'local', 'claude'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  if (process.platform === 'darwin') {
    return findDesktopClaudeCodeBinaryBlock(
      path.join(home, 'Library', 'Application Support', 'Claude', 'claude-code'),
    );
  }
  return null;
}

export interface ClaudeUsageCommandReadingBlock extends ClaudeUsageTextReadingBlock {
  /** When Claude Code answered, epoch ms. */
  asOfMs: number;
}

export type ClaudeUsageCommandResultBlock =
  | { ok: true; reading: ClaudeUsageCommandReadingBlock; logError?: string }
  | { ok: false; error: string };

function runUsageCommandBlock(binary: string): Promise<ClaudeUsageCommandResultBlock> {
  const home = os.homedir();
  const merged = [
    path.dirname(binary),
    '/opt/homebrew/bin',
    '/usr/local/bin',
    path.join(home, '.local', 'bin'),
    ...(process.env.PATH ?? '').split(':').filter(Boolean),
  ].join(':');

  return new Promise((resolve) => {
    const child = execFile(
      binary,
      CLAUDE_USAGE_ARGS_BLOCK,
      {
        cwd: resolveChildCwdBlock(),
        env: { ...process.env, PATH: merged, FORCE_COLOR: '0', THINKSPC_INCOGNITO: '1' },
        timeout: CLAUDE_USAGE_TIMEOUT_MS_BLOCK,
        maxBuffer: 1024 * 1024,
        encoding: 'utf8',
      },
      (error, stdout) => {
        if (error) {
          resolve({ ok: false, error: `claude /usage failed: ${error.message}` });
          return;
        }
        let text: string;
        try {
          const parsed = JSON.parse(stdout) as { result?: unknown; is_error?: unknown };
          if (parsed.is_error === true || typeof parsed.result !== 'string') {
            resolve({ ok: false, error: 'claude /usage returned no result' });
            return;
          }
          text = parsed.result;
        } catch {
          resolve({ ok: false, error: 'claude /usage output was not JSON' });
          return;
        }
        const nowMs = Date.now();
        const reading = parseClaudeUsageTextBlock(text, nowMs);
        if (!reading) {
          // The wording changed, or this login has no plan meters (API key,
          // logged out). The first line says which, without dumping the rest.
          resolve({ ok: false, error: `claude /usage had no meters: ${text.split('\n')[0].slice(0, 160)}` });
          return;
        }
        resolve({ ok: true, reading: { ...reading, asOfMs: nowMs } });
      },
    );
    // `claude -p` waits three seconds for piped input on an open stdin before
    // answering; there is none to give.
    child.stdin?.end();
  });
}

/**
 * Append a `/usage` reading to the Claude usage log, beside the status line's
 * rows. Without it the meters move for someone who works only in the desktop
 * app but the per-day chart stays empty: the chart is built from this log, and
 * the status line that normally fills it never runs there.
 *
 * The row names no session (`src: 'usage-command'` instead of `sid`) and has
 * no spend, so the reader treats it as a reading of the account-wide meter and
 * never as a spender. Returns the error instead of throwing: a failed write
 * must not cost the person their meters.
 */
export function appendClaudeUsageCommandSampleBlock(
  reading: ClaudeUsageCommandReadingBlock,
  logDir: string = AI_USAGE_LOG_DIR_BLOCK,
): string | null {
  if (!reading.session && !reading.weekly) return null;
  try {
    const row = {
      t: Math.floor(reading.asOfMs / 1000),
      p: 'claude',
      src: 'usage-command',
      fh: reading.session?.usedPercent ?? null,
      fhr: reading.session?.resetsAt ?? null,
      sd: reading.weekly?.usedPercent ?? null,
      sdr: reading.weekly?.resetsAt ?? null,
    };
    const month = new Date(reading.asOfMs).toISOString().slice(0, 7);
    const dir = path.join(logDir, 'claude');
    appendLinesSyncBlock(path.join(dir, `${month}.jsonl`), [JSON.stringify(row)]);
    return null;
  } catch (error) {
    return `claude usage sample failed: ${error instanceof Error ? error.message : String(error)}`;
  }
}

let lastRunMsBlock = 0;
let lastResultBlock: ClaudeUsageCommandResultBlock | null = null;
let inFlightBlock: Promise<ClaudeUsageCommandResultBlock> | null = null;

/**
 * Ask Claude Code for the meters. Runs only when the card reads (no timer), at
 * most once a minute, and concurrent reads share one child.
 */
export function readClaudeUsageCommandBlock(nowMs: number = Date.now()): Promise<ClaudeUsageCommandResultBlock> {
  if (inFlightBlock) return inFlightBlock;
  if (lastResultBlock && nowMs - lastRunMsBlock < CLAUDE_USAGE_MIN_INTERVAL_MS_BLOCK) {
    return Promise.resolve(lastResultBlock);
  }
  const binary = resolveClaudeCodeBinaryBlock();
  if (!binary) return Promise.resolve({ ok: false, error: 'Claude Code not found' });

  lastRunMsBlock = nowMs;
  inFlightBlock = runUsageCommandBlock(binary).then((result) => {
    if ('reading' in result) {
      // Once per run, not per card read: a cached answer would repeat the row.
      const logError = appendClaudeUsageCommandSampleBlock(result.reading);
      if (logError) result = { ...result, logError };
    }
    lastResultBlock = result;
    inFlightBlock = null;
    return result;
  });
  return inFlightBlock;
}
