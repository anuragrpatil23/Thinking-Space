// Read-only access to native AI CLI session stores (Claude Code, Codex).
//
// Default locations (both tools save their transcripts as JSONL outside the vault):
//   Claude Code:  ~/.claude/projects/<encoded-cwd>/<sessionId>.jsonl
//   Codex:        ~/.codex/sessions/YYYY/MM/DD/rollout-<isots>-<id>.jsonl
//
// The user can re-point either root (Settings ▸ AI Activity ▸ Session sources);
// overrides persist in `userData/state/ai-session-roots.json`. List+read APIs
// are locked to the configured roots — any path that resolves outside is
// rejected. The renderer never sees absolute session paths; it works with
// paths relative to each store's root.

import { app } from 'electron';
import * as fs from 'fs';
import * as fsPromises from 'fs/promises';
import * as os from 'os';
import * as path from 'path';

import { atomicWriteFileSyncBlock } from './atomicWriteBlock';
import { readJsonToChangeSyncBlock } from './jsonFileBlock';
import { readTranscriptPieceBlock, type TranscriptPieceBlock } from './transcriptPieceBlock';
import { transcriptTalkLineBlock } from './transcriptLineBlock';

export type NativeAiSource = 'claude' | 'codex';

export interface NativeSessionEntry {
  source: NativeAiSource;
  /** Path relative to the source root (forward slashes). */
  relPath: string;
  /** Unix-seconds mtime — used for incremental cache invalidation. */
  mtime: number;
  size: number;
}

const DEFAULT_ROOTS: Record<NativeAiSource, string> = {
  claude: path.join(os.homedir(), '.claude', 'projects'),
  codex: path.join(os.homedir(), '.codex', 'sessions'),
};

export interface NativeAiRootsBlock {
  /** Effective root per source (override or default). */
  claude: string;
  codex: string;
  /** Built-in defaults, so the UI can show/reset them. */
  claudeDefault: string;
  codexDefault: string;
}

function getRootsConfigPathBlock(): string {
  return path.join(app.getPath('userData'), 'state', 'ai-session-roots.json');
}

function normalizeRootOverride(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  let v = value.trim();
  if (!v) return null;
  if (v === '~' || v.startsWith('~/')) v = path.join(os.homedir(), v.slice(1));
  if (!path.isAbsolute(v)) return null;
  return path.resolve(v);
}

let cachedRoots: NativeAiRootsBlock | null = null;

/** The file may have been changed from outside (`thinkspc settings`): read it again when next asked. */
export function forgetNativeAiRootsBlock(): void { cachedRoots = null; }

export function readNativeAiRootsBlock(): NativeAiRootsBlock {
  if (cachedRoots) return cachedRoots;
  let overrides: Record<string, unknown> = {};
  try {
    const raw = fs.readFileSync(getRootsConfigPathBlock(), 'utf-8');
    if (raw.trim()) overrides = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    // Missing/corrupt config — fall back to defaults.
  }
  cachedRoots = {
    claude: normalizeRootOverride(overrides.claude) ?? DEFAULT_ROOTS.claude,
    codex: normalizeRootOverride(overrides.codex) ?? DEFAULT_ROOTS.codex,
    claudeDefault: DEFAULT_ROOTS.claude,
    codexDefault: DEFAULT_ROOTS.codex,
  };
  return cachedRoots;
}

/**
 * Persist root overrides. `null`/empty string resets a source to its default.
 * A non-empty value must be an absolute path (after `~` expansion) or it throws.
 */
/**
 * The roots in `next` that are new: an absolute folder that is neither the
 * built-in default nor the root already in use. Main asks the user about these
 * before storing them, so the renderer cannot point a source at a folder by
 * naming it. Throws on a value that is not an absolute path, like the write.
 */
export function newNativeAiRootsBlock(
  next: Partial<Record<NativeAiSource, string | null>>,
): Array<{ source: NativeAiSource; root: string }> {
  const current = readNativeAiRootsBlock();
  const out: Array<{ source: NativeAiSource; root: string }> = [];
  for (const source of ['claude', 'codex'] as const) {
    if (!next || !(source in next)) continue;
    const raw = next[source];
    if (raw == null || !String(raw).trim()) continue;
    const normalized = normalizeRootOverride(raw);
    if (!normalized) throw new Error(`Session root for ${source} must be an absolute path: ${raw}`);
    if (normalized !== DEFAULT_ROOTS[source] && normalized !== current[source]) out.push({ source, root: normalized });
  }
  return out;
}

export function writeNativeAiRootsBlock(
  next: Partial<Record<NativeAiSource, string | null>>,
): NativeAiRootsBlock {
  // As the file is now, not as it was last read; throws when that cannot be told
  const kept = (readJsonToChangeSyncBlock(getRootsConfigPathBlock()) ?? {}) as Record<string, unknown>;
  const stored: Partial<Record<NativeAiSource, string>> = {};
  for (const source of ['claude', 'codex'] as const) {
    const raw = source in next ? next[source] : normalizeRootOverride(kept[source]);
    if (raw == null || !String(raw).trim()) continue; // reset → omit from config
    const normalized = normalizeRootOverride(raw);
    if (!normalized) {
      throw new Error(`Session root for ${source} must be an absolute path: ${raw}`);
    }
    if (normalized !== DEFAULT_ROOTS[source]) stored[source] = normalized;
  }
  atomicWriteFileSyncBlock(getRootsConfigPathBlock(), JSON.stringify(stored, null, 2), 0o600);
  cachedRoots = null;
  return readNativeAiRootsBlock();
}

function rootFor(source: NativeAiSource): string {
  const roots = readNativeAiRootsBlock();
  return source === 'claude' ? roots.claude : roots.codex;
}

function relPosix(absPath: string, root: string): string {
  return path.relative(root, absPath).split(path.sep).join('/');
}

/**
 * Resolve a renderer-supplied relative path against the source root, ensuring
 * the resolved path stays inside the root. Returns null if the path escapes.
 */
function safeResolveBlock(source: NativeAiSource, relPath: string): string | null {
  const root = rootFor(source);
  // Reject absolute paths and any segment that's `..`.
  if (path.isAbsolute(relPath)) return null;
  const normalized = path.normalize(relPath);
  if (normalized.startsWith('..')) return null;
  const resolved = path.resolve(root, normalized);
  const rootResolved = path.resolve(root);
  const rel = path.relative(rootResolved, resolved);
  if (rel.startsWith('..') || path.isAbsolute(rel)) return null;
  // Only transcripts. The root can be changed in Settings, so without this a
  // root pointed at a folder of something else would turn into a file reader.
  if (!resolved.endsWith('.jsonl')) return null;
  return resolved;
}

async function walkJsonlBlock(
  source: NativeAiSource,
  startDir: string,
  out: NativeSessionEntry[],
): Promise<void> {
  let entries: fs.Dirent[];
  try {
    entries = await fsPromises.readdir(startDir, { withFileTypes: true });
  } catch {
    return;
  }
  const subdirs: Promise<void>[] = [];
  const fileStats: Promise<void>[] = [];
  const root = rootFor(source);
  for (const entry of entries) {
    const full = path.join(startDir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name.startsWith('.')) continue;
      subdirs.push(walkJsonlBlock(source, full, out));
    } else if (entry.isFile() && entry.name.endsWith('.jsonl')) {
      fileStats.push(
        fsPromises.stat(full).then(stat => {
          out.push({
            source,
            relPath: relPosix(full, root),
            mtime: Math.floor(stat.mtimeMs / 1000),
            size: stat.size,
          });
        }).catch(() => {
          /* unreadable file — skip */
        }),
      );
    }
  }
  await Promise.all([...subdirs, Promise.all(fileStats)]);
}

export async function listNativeAiSessionsBlock(): Promise<NativeSessionEntry[]> {
  const out: NativeSessionEntry[] = [];
  // Each store may or may not exist on a given machine — treat missing roots
  // as "no sessions" rather than errors.
  await Promise.all([
    walkJsonlBlock('claude', rootFor('claude'), out).catch(() => undefined),
    walkJsonlBlock('codex', rootFor('codex'), out).catch(() => undefined),
  ]);
  return out;
}

/**
 * Read Claude Code's permanent prompt log (`~/.claude/history.jsonl` — sibling
 * of the projects root). It survives transcript cleanup, so the renderer uses
 * it to reconstruct sessions whose JSONL transcripts were deleted. Returns ''
 * when the file doesn't exist.
 */
export async function readClaudeHistoryBlock(): Promise<string> {
  const claudeRoot = readNativeAiRootsBlock().claude;
  const historyPath = path.join(path.dirname(claudeRoot), 'history.jsonl');
  try {
    return await fsPromises.readFile(historyPath, 'utf-8');
  } catch {
    return '';
  }
}

export async function readNativeAiSessionBlock(
  source: NativeAiSource,
  relPath: string,
): Promise<string> {
  const abs = safeResolveBlock(source, relPath);
  if (!abs) throw new Error(`Rejected unsafe native session path: ${source}:${relPath}`);
  return fsPromises.readFile(abs, 'utf-8');
}

/** One piece of a transcript (`readTranscriptPieceBlock`): the lines of it that the session parse reads, a
 *  piece at a time, so neither side holds a large transcript whole. Same root lock as a full read. */
export async function readNativeAiSessionPieceBlock(
  source: NativeAiSource,
  relPath: string,
  offset: number,
): Promise<TranscriptPieceBlock> {
  const abs = safeResolveBlock(source, relPath);
  if (!abs) throw new Error(`Rejected unsafe native session path: ${source}:${relPath}`);
  return readTranscriptPieceBlock(abs, offset, source);
}

/** How far back a read-since may go, whatever the window: a session writing enormous amounts can't fill memory. */
const MAX_SINCE_BYTES = 16 * 1024 * 1024;
/** The same for one sitting, which is asked for one at a time, counted in what is handed over; what is past this is cut. */
const MAX_SITTING_BYTES = 64 * 1024 * 1024;
const CHUNK_BYTES = 1024 * 1024;
const NEWLINE = 0x0a;
const LINE_TIME = /"timestamp":"([^"]+)"/;

/**
 * A native transcript's lines from `sinceMs` on, cut at line boundaries by each line's own timestamp: read
 * backwards from the end a chunk at a time until a line older than `sinceMs` is reached (or 16 MB), never the
 * whole file. For readers that want only a session's latest activity (2026-12-04: whole reads of busy 100 MB
 * transcripts ran main out of memory). A line with no timestamp is kept with its neighbours. Same root lock as
 * a full read.
 */
export async function readNativeAiSessionSinceBlock(
  source: NativeAiSource,
  relPath: string,
  sinceMs: number,
): Promise<string> {
  const abs = safeResolveBlock(source, relPath);
  if (!abs) throw new Error(`Rejected unsafe native session path: ${source}:${relPath}`);
  return readTranscriptSinceBlock(abs, sinceMs);
}

/** readNativeAiSessionSinceBlock's reading, on a path already checked. */
export async function readTranscriptSinceBlock(abs: string, sinceMs: number): Promise<string> {
  const since = Number(sinceMs) || 0;
  const handle = await fsPromises.open(abs, 'r');
  try {
    const { size } = await handle.stat();
    const chunks: Buffer[] = [];
    let start = size;
    let reachedOlder = false;
    while (start > 0 && size - start < MAX_SINCE_BYTES && !reachedOlder) {
      const from = Math.max(0, start - CHUNK_BYTES, size - MAX_SINCE_BYTES);
      const chunk = Buffer.alloc(start - from);
      await handle.read(chunk, 0, chunk.length, from);
      chunks.unshift(chunk);
      start = from;
      // The first whole line of what has been read so far: older than the cut means this is far enough back.
      const head = Buffer.concat(chunks.slice(0, 2)).toString('utf-8');
      const firstWhole = start === 0 ? head : head.slice(head.indexOf('\n') + 1);
      const stamp = LINE_TIME.exec(firstWhole.slice(0, 4000))?.[1];
      if (stamp && Date.parse(stamp) < since) reachedOlder = true;
    }
    let text = Buffer.concat(chunks).toString('utf-8');
    if (start > 0) text = text.slice(text.indexOf('\n') + 1);
    // Keep the lines from the first one inside the window on.
    const lines = text.split('\n');
    const first = lines.findIndex((line) => {
      const stamp = LINE_TIME.exec(line.slice(0, 4000))?.[1];
      return stamp !== undefined && Date.parse(stamp) >= since;
    });
    return first < 0 ? '' : lines.slice(first).join('\n');
  } finally {
    await handle.close();
  }
}

const PROBE_BYTES = 256 * 1024;

/**
 * The time of the first line after `offset` that says one (the partial line there is skipped), looking no
 * further than `limit`; null when there is none before it. Looks further and further on: a pasted picture or a
 * long tool result is a line of a megabyte or more with no time near its start.
 */
async function lineTimeAtBlock(handle: fsPromises.FileHandle, offset: number, limit: number): Promise<number | null> {
  for (let length = PROBE_BYTES; ; length *= 2) {
    const probe = Buffer.alloc(Math.min(length, limit - offset));
    await handle.read(probe, 0, probe.length, offset);
    const lines = probe.toString('utf-8').split('\n');
    for (const line of offset === 0 ? lines : lines.slice(1)) {
      const ms = Date.parse(LINE_TIME.exec(line.slice(0, 4000))?.[1] ?? '');
      if (Number.isFinite(ms)) return ms;
    }
    if (probe.length < length) return null;
  }
}

/**
 * A native transcript's lines between `startMs` and `endMs` (one sitting), never the whole file: a binary
 * search on the lines' timestamps finds where the sitting starts, then lines are read forward until one is
 * past its end (at most 64 MB). For an AI summary of one sitting (2026-12-04: digests queued at startup each
 * read a whole 100 MB transcript and ran main out of memory). A line with no timestamp is kept with its
 * neighbours. The bytes of pictures and the long texts of records that are no part of the talk stay out (transcriptTalkLineBlock):
 * they were nine tenths of a sitting, 67 MB carried to the page for 0.1 MB of words (2026-12-24). Same root lock as a full read.
 */
export async function readNativeAiSessionBetweenBlock(
  source: NativeAiSource,
  relPath: string,
  startMs: number,
  endMs: number,
): Promise<string> {
  const abs = safeResolveBlock(source, relPath);
  if (!abs) throw new Error(`Rejected unsafe native session path: ${source}:${relPath}`);
  return readTranscriptBetweenBlock(abs, startMs, endMs, source);
}

/** readNativeAiSessionBetweenBlock's reading, on a path already checked. */
export async function readTranscriptBetweenBlock(abs: string, startMs: number, endMs: number, source: NativeAiSource = 'claude'): Promise<string> {
  const from = Number(startMs) || 0;
  const to = Number.isFinite(Number(endMs)) ? Number(endMs) : Number.MAX_SAFE_INTEGER;
  const handle = await fsPromises.open(abs, 'r');
  try {
    const { size } = await handle.stat();
    // The last offset whose first whole line is still before the sitting: everything after it is read.
    let lo = 0;
    let hi = size;
    while (hi - lo > CHUNK_BYTES) {
      const mid = Math.floor((lo + hi) / 2);
      const found = await lineTimeAtBlock(handle, mid, hi);
      if (found !== null && found < from) lo = mid;
      else hi = mid;
    }
    const out: string[] = [];
    let given = 0;
    /** False when the line is past the sitting. */
    const take = (line: Buffer): boolean => {
      const ms = Date.parse(LINE_TIME.exec(line.toString('utf-8', 0, 4000))?.[1] ?? '');
      if (ms > to) return false;
      if (ms < from) return true;
      const text = transcriptTalkLineBlock(source, line);
      out.push(text);
      given += text.length;
      return true;
    };
    // The start of a line that ends in a later chunk. Cut on the bytes: a chunk can end within a letter.
    let begun: Buffer[] = [];
    let isFirst = lo !== 0;
    let isDone = false;
    for (let offset = lo; offset < size && given < MAX_SITTING_BYTES && !isDone;) {
      const chunk = Buffer.allocUnsafe(Math.min(CHUNK_BYTES, size - offset));
      const { bytesRead } = await handle.read(chunk, 0, chunk.length, offset);
      if (bytesRead === 0) break;
      offset += bytesRead;
      let at = 0;
      for (let end = chunk.indexOf(NEWLINE); end >= 0 && end < bytesRead && !isDone; end = chunk.indexOf(NEWLINE, at)) {
        const line = Buffer.concat([...begun, chunk.subarray(at, end)]);
        begun = [];
        at = end + 1;
        if (isFirst) isFirst = false;
        else isDone = !take(line);
      }
      if (at < bytesRead) begun.push(chunk.subarray(at, bytesRead));
    }
    if (!isDone && begun.length > 0) take(Buffer.concat(begun));
    return out.join('\n');
  } finally {
    await handle.close();
  }
}
