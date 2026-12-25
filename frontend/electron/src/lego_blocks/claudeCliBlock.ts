import { spawn, type ChildProcess } from 'child_process';
import * as path from 'path';
import { pathToFileURL } from 'url';
import { childEndsBlock } from './childEndsBlock';
import { resolveChildCwdBlock } from './childProcessCwdBlock';
import { resolveClaudeCodeBinaryBlock } from './claudeUsageCommandBlock';

// Shell-out adapter for the Claude Code CLI (`claude -p`). Pro-plan users
// already pay for Claude via subscription; hitting the API SDK on top of
// that would double-bill them. The CLI reuses the same OAuth login that
// the interactive Claude Code session uses, so no separate credential
// setup is needed.
//
// Trade-offs vs. the SDK path:
//   - No streaming (we buffer stdout). Fine for the current internal
//     intelligence tasks (chain digest, day atom) which return < 2K tokens.
//   - No native tool calling / structured output. If the caller needs
//     tools or a JSON schema they should stay on the SDK provider.
//   - `--model` accepts aliases (haiku/sonnet/opus) or full model ids.
//
// Incognito: `--no-session-persistence` is the primary boundary. The existing
// cleanup fallback remains during rollout because older CLI versions may still
// capture a JSONL under
// `~/.claude/projects/<encoded-cwd>/<sessionId>.jsonl`, and the user's
// SessionEnd hook mirrors it into the vault at `ai-activity/raw-sessions/claude-code/`.
// Because THIS caller is the AI-activity summarizer itself, letting those
// traces stick around means the next summarizer run sees its own previous
// invocations as new "activity" — recursive noise. We use
// `--output-format json` to capture the session_id and, right after the
// process exits, delete both the JSONL and the vault mirror via the shared
// cleanup module (same one the scheduler runner uses for one-shot jobs).
//
// The `claude` binary is looked up on PATH, augmented with common install
// locations so it resolves when the app is launched from Finder rather
// than a terminal.

export interface ClaudeCliChatRequestBlock {
  model: string;
  system: string;
  userPrompt: string;
  /** Millisecond wall-clock budget. Enforced by killing the process. */
  timeoutMs: number;
}

export interface ClaudeCliChatResponseBlock {
  ok: boolean;
  content?: string;
  error?: string;
  /** What Claude refused with (401, 429), when it was that. */
  httpStatus?: number;
  /** It is this question that has no answer (declined, or longer than it may be); another would have one. */
  isAboutQuestion?: boolean;
  /** Rounded to ms — used for telemetry. */
  latencyMs?: number;
}

// One answer to "where does Claude Code live on this machine", shared with the
// plan-usage read: the person's own CLI first (/opt/homebrew/bin, which the
// scheduler runner.mjs also defaults to), then the copy the desktop app ships.
function resolveClaudeBinaryBlock(): string {
  return resolveClaudeCodeBinaryBlock() ?? 'claude'; // PATH-resolved fallback.
}

function buildEnvBlock(): NodeJS.ProcessEnv {
  const home = process.env.HOME ?? '';
  const extraPaths = [
    '/usr/local/bin',
    '/opt/homebrew/bin',
    path.join(home, '.local', 'bin'),
  ].filter(Boolean);

  const existingPath = process.env.PATH ?? '';
  const merged = [...extraPaths, ...existingPath.split(':').filter(Boolean)].join(':');
  // THINKSPC_INCOGNITO surfaces to any SessionEnd hook the user might wire
  // up (e.g. render-session.sh); a hook that respects the flag can
  // early-exit instead of writing the vault mirror. Even without the hook
  // change we still nuke the mirror post-run — this flag is belt-and-braces.
  return {
    ...process.env,
    PATH: merged,
    FORCE_COLOR: '0',
    THINKSPC_INCOGNITO: '1',
  };
}

// Location of the shared cleanup module. Installed by schedulerProvisionBlock
// on every launch — the same on-disk copy the scheduler's runner.mjs uses,
// so this module and runner.mjs can never drift out of sync.
function resolveCleanupModuleUrlBlock(): string {
  const installed = path.join(
    process.env.HOME ?? '',
    '.thinking-space', 'scheduler', 'claudeSessionCleanupBlock.mjs',
  );
  return pathToFileURL(installed).href;
}

interface CleanupModuleBlock {
  deleteClaudeSessionFilesBlock: (sessionId: string) => string[];
}

/**
 * Import an ESM module by URL from this CommonJS bundle.
 *
 * A plain `await import(url)` here is a trap: electron/tsconfig.json compiles
 * this file with `"module": "CommonJS"`, and TypeScript downlevels dynamic
 * import into `Promise.resolve(url).then(s => require(s))`. `require` cannot
 * load a `file://` URL, and cannot load `.mjs` at all — so the import threw on
 * every call, the catch below swallowed it, and cleanup was a silent no-op for
 * the entire Electron path. The scheduler's runner.mjs is real ESM and imports
 * the same module fine, which is why its cleanup worked and this one didn't;
 * the visible symptom was ~78 summarizer transcripts surfacing in the AI
 * activity panel as sessions the user never ran.
 *
 * `new Function` keeps the `import` out of TypeScript's reach so it survives to
 * runtime as a genuine ESM import, which Electron's Node supports from CJS.
 */
const importEsmModuleBlock = new Function('url', 'return import(url);') as
  (url: string) => Promise<Record<string, unknown>>;

let cachedCleanupModule: Promise<CleanupModuleBlock | null> | null = null;
async function loadCleanupModuleBlock(): Promise<CleanupModuleBlock | null> {
  if (!cachedCleanupModule) {
    cachedCleanupModule = (async () => {
      try {
        const mod = await importEsmModuleBlock(resolveCleanupModuleUrlBlock());
        if (typeof mod.deleteClaudeSessionFilesBlock !== 'function') return null;
        return mod as unknown as CleanupModuleBlock;
      } catch {
        // Provisioning hasn't run yet (first launch) or the file was
        // deleted. Cleanup silently degrades — the tradeoff is one stray
        // session file, no functional breakage.
        return null;
      }
    })();
  }
  return cachedCleanupModule;
}

/** Best-effort cleanup with a short retry to cover the race where the
 *  SessionEnd hook writes the vault mirror moments after the child exits.
 *  Two passes ~1s apart is enough for the hook to have flushed. */
async function scheduleSessionCleanupBlock(sessionId: string): Promise<void> {
  const mod = await loadCleanupModuleBlock();
  if (!mod) return;
  try { mod.deleteClaudeSessionFilesBlock(sessionId); } catch { /* best effort */ }
  setTimeout(() => {
    try { mod.deleteClaudeSessionFilesBlock(sessionId); } catch { /* best effort */ }
  }, 1000);
}

interface ParsedClaudeResultBlock {
  content: string;
  sessionId: string | null;
  /** Claude Code says its words are a problem (a limit reached, no network, not logged in), not an answer. */
  isError: boolean;
  httpStatus?: number;
  isAboutQuestion?: boolean;
}

/** Parse `claude -p --output-format json` stdout. The CLI returns a single
 *  JSON envelope with at least `result` (assistant text) and `session_id`.
 *  Defensive: falls back to raw stdout if the payload isn't parseable JSON,
 *  so an unexpected CLI version doesn't break the summarizer path. */
function parseClaudeJsonOutputBlock(stdout: string): ParsedClaudeResultBlock {
  const trimmed = stdout.trim();
  if (!trimmed) return { content: '', sessionId: null, isError: false };
  try {
    const obj = JSON.parse(trimmed) as {
      result?: unknown;
      session_id?: unknown;
      is_error?: unknown;
      api_error_status?: unknown;
      stop_reason?: unknown;
    };
    // Refused, or stopped in the middle: no answer, whether or not this version calls it an error.
    const isRefused = obj.stop_reason === 'refusal';
    const isCutOff = obj.stop_reason === 'max_tokens' && obj.is_error !== true;
    const content = isCutOff ? 'The answer was cut off before its end.' : typeof obj.result === 'string' ? obj.result : '';
    const sessionId = typeof obj.session_id === 'string' ? obj.session_id : null;
    return {
      content,
      sessionId,
      isError: obj.is_error === true || isRefused || isCutOff,
      ...(typeof obj.api_error_status === 'number' ? { httpStatus: obj.api_error_status } : {}),
      ...(isRefused || isCutOff || /output token maximum|prompt is too long/i.test(content) ? { isAboutQuestion: true } : {}),
    };
  } catch {
    return { content: trimmed, sessionId: null, isError: false };
  }
}

const runningProcesses = new Map<string, ChildProcess>();
// An app that quits leaves its children running: the question went on, for an answer nobody reads, out of
// the person's plan.
process.once('exit', () => { for (const proc of runningProcesses.values()) proc.kill('SIGTERM'); });

export async function invokeClaudeCliChatBlock(
  requestId: string,
  request: ClaudeCliChatRequestBlock,
): Promise<ClaudeCliChatResponseBlock> {
  const started = Date.now();
  // Text in, text out. It runs in the vault, where a page may write `.claude/commands/x.md`: such a
  // file can hold a shell line, and the prompt `/x` would run it. Tools are off for the same reason.
  const args = ['-p', '--no-session-persistence', '--disable-slash-commands', '--tools', ''];
  if (request.model) args.push('--model', request.model);
  if (request.system) args.push('--system-prompt', request.system);
  // json output gives us `session_id` + `result` in one buffered payload so
  // we can (a) hand the assistant text back to the caller and (b) know
  // which JSONL to nuke from ~/.claude/projects.
  args.push('--output-format', 'json');
  // A prompt that starts with a dash would be read as an option, and some options run a program
  args.push(request.userPrompt.startsWith('-') ? `\n${request.userPrompt}` : request.userPrompt);

  return await new Promise<ClaudeCliChatResponseBlock>((resolve) => {
    let proc: ChildProcess;
    try {
      proc = spawn(resolveClaudeBinaryBlock(), args, {
        cwd: resolveChildCwdBlock(),
        env: buildEnvBlock(),
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (err) {
      resolve({ ok: false, error: `spawn failed: ${err instanceof Error ? err.message : String(err)}` });
      return;
    }

    runningProcesses.set(requestId, proc);
    const child = childEndsBlock(proc);

    let stdout = '';
    let stderr = '';
    let timedOut = false;
    let cancelled = false;

    const timer = setTimeout(() => {
      timedOut = true;
      child.end();
    }, request.timeoutMs);

    // A letter of several bytes can arrive in two pieces
    proc.stdout?.setEncoding?.('utf8');
    proc.stdout?.on('data', (d: Buffer | string) => { stdout += d.toString(); });
    proc.stderr?.on('data', (d: Buffer) => { stderr += d.toString(); });

    proc.on('error', (err: Error) => {
      clearTimeout(timer);
      runningProcesses.delete(requestId);
      resolve({ ok: false, error: `process error: ${err.message}` });
    });

    proc.on('close', (code: number | null) => {
      clearTimeout(timer);
      runningProcesses.delete(requestId);
      const latencyMs = Date.now() - started;
      if (cancelled) {
        resolve({ ok: false, error: 'cancelled', latencyMs });
        return;
      }
      if (timedOut) {
        resolve({ ok: false, error: `timeout after ${request.timeoutMs}ms`, latencyMs });
        return;
      }
      const trimmed = stdout.trim();
      if (code !== 0 && !trimmed) {
        resolve({ ok: false, error: stderr.trim() || `exit ${code}`, latencyMs });
        return;
      }
      const parsed = parseClaudeJsonOutputBlock(trimmed);
      // Fire cleanup as soon as we know the session id — no need to await
      // (the caller only cares about the response text). The retry inside
      // scheduleSessionCleanupBlock covers the SessionEnd-hook race.
      if (parsed.sessionId) void scheduleSessionCleanupBlock(parsed.sessionId);
      // The words of a problem come where the answer would, and some versions end with 0 all the same.
      // Given on as an answer they were kept as the summary of a session or a week.
      const isError = parsed.isError || code !== 0;
      if (/^Not logged in/i.test(parsed.content) || (isError && /Please run \/login/i.test(parsed.content))) {
        resolve({ ok: false, error: 'not-logged-in', latencyMs });
        return;
      }
      if (isError) {
        const { httpStatus, isAboutQuestion } = parsed;
        resolve({ ok: false, error: parsed.content.trim() || stderr.trim() || `exit ${code}`, httpStatus, isAboutQuestion, latencyMs });
        return;
      }
      resolve({ ok: true, content: parsed.content, latencyMs });
    });

    // Set the cancel hook after `on(close)` — otherwise a cancel that
    // arrives between spawn and listener setup would race the kill.
    ;(proc as ChildProcess & { _cancel?: () => void })._cancel = () => {
      cancelled = true;
      child.end();
    };
  });
}

export function cancelClaudeCliRequestBlock(requestId: string): void {
  const proc = runningProcesses.get(requestId) as
    | (ChildProcess & { _cancel?: () => void })
    | undefined;
  if (!proc) return;
  if (proc._cancel) proc._cancel();
  else proc.kill('SIGTERM');
}

/** `claude --version` answers in well under a second; one that is being updated may never. */
const PROBE_LIMIT_MS = 15_000;

// Availability probe: does `claude` resolve on PATH? Only a yes is kept: Claude Code may be
// installed, or be done with an update, while the app is open.
let cachedVersion: string | null = null;

export async function probeClaudeCliBlock(): Promise<{ available: boolean; version: string | null }> {
  if (cachedVersion !== null) return { available: true, version: cachedVersion };
  return await new Promise((resolve) => {
    const proc = spawn(resolveClaudeBinaryBlock(), ['--version'], {
      cwd: resolveChildCwdBlock(),
      env: buildEnvBlock(),
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const limit = setTimeout(childEndsBlock(proc).end, PROBE_LIMIT_MS);
    let out = '';
    proc.stdout?.on('data', (d: Buffer) => { out += d.toString(); });
    proc.on('error', () => {
      clearTimeout(limit);
      resolve({ available: false, version: null });
    });
    proc.on('close', (code: number | null) => {
      clearTimeout(limit);
      if (code === 0) cachedVersion = out.trim();
      resolve({ available: code === 0, version: code === 0 ? cachedVersion : null });
    });
  });
}
