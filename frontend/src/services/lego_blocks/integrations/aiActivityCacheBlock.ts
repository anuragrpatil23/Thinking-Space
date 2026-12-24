// Vault-backed cache for parsed Claude Code / Codex sessions.
//
// Four layers, fastest first:
//   1. Module-level in-memory snapshot (shared across every hook / component).
//      Returned instantly on subsequent calls — second mount is free.
//   2. Device-persisted snapshot in IndexedDB (aiActivitySnapshotStoreBlock).
//      Cold launches (iOS kills the WKWebView on background) paint from it
//      immediately while the full load runs behind; subscribers are notified
//      when the fresh result lands.
//   3. On-disk JSON cache in the vault (survives app restarts, and iCloud
//      carries the Mac's parses to the phone). Split into one file per month
//      of session start, so a busy agent day rewrites only the current
//      month's file instead of the whole multi-MB cache. Each month file is
//      fingerprinted by stat, so unchanged months skip the read + JSON.parse.
//   4. Parse from the raw session markdown (only for files whose mtime changed
//      since the on-disk cache was written).
//
// Concurrent callers share the same in-flight load promise so the post-it
// hook and the activity panel never duplicate the vault walk.

import type { VaultFS, VaultEntry } from '@/services/lego_blocks/integrations/fsBlock'
import { rareWriteBlock } from '@/services/lego_blocks/units/rareWriteBlock'
import { walkedNotesBlock } from '@/services/lego_blocks/integrations/recentNotesBlock'
import { walkVaultFoldersBlock } from '@/services/lego_blocks/integrations/walkVaultFoldersBlock'
import {
  parseVaultSessionsBlock,
  type ParsedSession,
} from '@/services/lego_blocks/units/aiActivityParserBlock'
import {
  listNativeAiSessions,
  loadAndParseNativeAiSession,
  runNativeSessionReads,
  nativeAiSourcesAvailable,
  readClaudeHistory,
} from '@/services/lego_blocks/integrations/nativeAiSessionsBlock'
import { parseClaudeHistoryBlock } from '@/services/lego_blocks/units/claudeHistoryParserBlock'
import { setWakingTimesBlock, wakingTimesBlock, writingSpansBlock } from '@/services/lego_blocks/units/wakingDayBlock'
import { foldSubagentRowsBlock } from '@/services/lego_blocks/units/aiActivitySubagentRowsBlock'
import { sessionIdOf } from '@/services/lego_blocks/units/nativeAiSessionParserBlock'
import { readVaultSessionPrefixesBlock } from '@/services/lego_blocks/units/aiActivitySourcesBlock'
import { loadMemorizedSessions } from '@/services/lego_blocks/integrations/memorizedReadingBlock'
import { loadThinkingspaceReadingSessions } from '@/services/lego_blocks/integrations/thinkingspaceReadingBlock'
import { loadManualSessions } from '@/services/lego_blocks/integrations/manualSessionBlock'
import {
  clearPersistedAiActivitySnapshotBlock,
  readPersistedAiActivitySnapshotBlock,
  writePersistedAiActivitySnapshotBlock,
} from '@/services/lego_blocks/integrations/aiActivitySnapshotStoreBlock'
import {
  readAiActivityCacheStoreBlock,
  resetAiActivityCacheStoreBlock,
  keepAiActivityCacheBlock,
  type AiActivityCacheFile,
} from '@/services/lego_blocks/integrations/aiActivityCacheStoreBlock'
import { getStoredVaultRoot } from '@/services/lego_blocks/units/storageKeyBlock'
import { readAiActivitySpawnPatternsBlock } from '@/services/lego_blocks/units/aiActivitySpawnPatternsBlock'
import { isSpawnedKickoffBlock } from '@/services/lego_blocks/units/sessionAuthorshipBlock'

/** Whether the user's current spawn patterns would classify this cached file
 *  differently from how it was parsed. Window 0 (the row whose path has no
 *  `#w` suffix) carries the opening prompt; a row cached without the field is
 *  treated as flipped so it re-parses once. */
function spawnVerdictFlipped(windows: ParsedSession[], patterns: readonly string[]): boolean {
  const w0 = windows.find(s => !s.path.includes('#w'))
  if (!w0 || w0.openingPrompt === undefined) return true
  const now = w0.openingPrompt !== null && isSpawnedKickoffBlock(w0.openingPrompt, patterns)
  return now !== (w0.spawned === true)
}

// v12: project detection switched to the generic "cwd folder name" scheme and
// sessions now carry an explicit `cwd` — bump so every transcript re-classifies.
// v13: cwd detection now validates the captured value is a real path (rejects
// shell/JSON fragments like `$(pwd | sed...`) and scans all matches for the
// first sane one — re-parse so garbage project buckets disappear.
// v14: chat exports (chatgpt/grok) cap created→updated spans at 6h — revisited
// conversations were producing multi-month "sessions"; re-parse to fix durations.
// v15: chat exports now parse real per-message body timestamps into per-sitting
// windows (`path#wN`) — frontmatter `updated` proved to be bulk-rewritten junk.
// v16: native Claude sessions now carry file-edit provenance (`touchedPaths`)
// for the vault-graph session lens; reparse so cached rows pick it up.
// v18: native sessions carry activeDurationMs (inter-message time, long pauses
// clamped) so the density sparkline reflects work, not wall-clock tab-open time.
// v19: a window's id is anchored to its first event (`<uuid>::<event-uuid>`)
// instead of its ordinal (`<uuid>::w2`), so an assignment cannot slide onto a
// different sitting when the windowing changes. Cached rows keep whatever id
// they were parsed with, and the id is the digest's ADDRESS — so without this
// bump every window keeps its old name and no digest ever lands at the new one.
// v20: tokens are attributed to the window that spent them (Claude sums its
// per-turn usage, Codex deltas its running total) instead of landing entirely
// on window 0. Cached rows carry the old all-on-window-0 split.
// v21: chat-export (chatgpt/grok) window ids are anchored to the first
// message's timestamp instead of the window's ordinal, matching what native
// sessions already do. Cached rows carry the old `::wN` form, which is the
// digest's ADDRESS — without the bump they keep it and no digest lands at the
// new one.
// v22: turns carry authorship (`human` / `agent` / `automation` / continuation),
// and automation-driven turns — Codex `<heartbeat>`, Claude Code
// `<task-notification>` — no longer anchor windows or own duration. This
// changes three things a cached row froze: window BOUNDS (an automation firing
// every ~10min was bridging the idle gap, so sittings ran hours past the last
// human turn), window IDENTITY (a window that opened on a heartbeat now opens
// on the first real turn, and the id is the digest's ADDRESS), and the row set
// itself (windows that were nothing but automation are no longer emitted).
// Cached rows carry all three in their old form, so without this bump the
// phantom durations stay on the timeline forever.
// v23: windows are split by ACTOR — the person vs agents (2026-11-26). A turn
// another session caused (`<cross-session-message>`, a peer notice, a
// launcher-spawned kickoff) is `delegated`: it anchors a window, but that
// window is `actor: 'agent'` and never merges with the person's. A scheduled
// prompt is automation; a compaction summary is a continuation. This moves
// window bounds and the row set for every session that ever received a peer
// message (from 2026-10-02 on), and adds touches/waits/wakes. Transcripts with
// none of these signals parse byte-identically (checked against all 1,464 on
// the author's machine), so their ids — the digests' addresses — are unchanged.
// v24: windows carry the session's own name (`sessionName`) and agent windows
// their `spawnedBy` parent; a compaction summary or a slash command's printed
// output no longer becomes a window's topic. v23 rows lack all three.
// v25: a forked session no longer counts the history it copied from the session
// it left (window bounds, message counts, tokens); a response's usage is the
// largest its lines report, not the first line's; a Codex model switched to
// mid-session is charged only its own part; what an automation spent before the
// first sitting is on that sitting; rows carry when the person wrote (`said`), and
// speaking again after a night's silence starts a sitting.
const CACHE_VERSION = 25

/** How long to trust the in-memory snapshot before re-walking on the next load call. */
const MEM_TTL_MS = 5 * 60 * 1000
/** Max concurrent fs.read calls when re-parsing changed sessions. */
const READ_CONCURRENCY = 16

/**
 * Compare file mtimes at whole-second resolution.
 *
 * Every adapter reports mtime as FRACTIONAL seconds from a different source —
 * Electron divides `stat.mtimeMs` by 1000, iOS reads `timeIntervalSince1970`,
 * the Capacitor Filesystem path divides its own ms value — and the cache
 * round-trips the number through JSON as a decimal string. Two of those steps
 * lose the low bits, so an exact `===` on the raw values reports "changed" for
 * files nobody touched: on the author's Mac 294 of 2,859 rows differed only in
 * the last ULP (…0964825 vs …0964823), and on iOS, where the value comes from
 * an entirely different API than the one that wrote the cache, it effectively
 * never matched.
 *
 * The cost of that was not a stale cache — it was correctness-preserving and
 * catastrophic: every launch re-read and re-parsed all ~1,500 vault transcripts
 * (~524 MB), which measured as a ~790 MB permanently-retained WebContent
 * footprint on iPad plus a 13-second 155% CPU burn at startup (see the iOS
 * Memory Contract). Flooring to seconds is what `vaultSyncOrch` already does
 * via `normalizeEpochSeconds`, and it works against caches already on disk
 * without a version bump.
 *
 * Tradeoff: a file rewritten within the same second as its cached parse is not
 * re-parsed. That is the same resolution make(1) and rsync have relied on for
 * decades, and these transcripts are append-on-session-end, not hot files.
 */
function sameMtimeBlock(a: number, b: number): boolean {
  if (!Number.isFinite(a) || !Number.isFinite(b)) return false
  return Math.floor(a) === Math.floor(b)
}

type CacheFile = AiActivityCacheFile

function emptyCache(): CacheFile {
  return { version: CACHE_VERSION, sessions: {}, updatedAt: 0 }
}

function vaultRootKey(): string {
  return getStoredVaultRoot() ?? ''
}

async function readCache(fs: VaultFS): Promise<CacheFile> {
  const cache = await readAiActivityCacheStoreBlock(fs, CACHE_VERSION, vaultRootKey(), nativeAiSourcesAvailable())
  return cache ?? emptyCache()
}

async function writeCache(fs: VaultFS, cache: CacheFile): Promise<void> {
  await keepAiActivityCacheBlock(fs, cache, vaultRootKey())
}

export interface LoadResult {
  sessions: ParsedSession[]
  /** Count of files re-parsed this load (0 means everything hit the cache). */
  reparsed: number
}

// ── Module-level snapshot ──────────────────────────────────────────────────
//
// _snapshot holds the most recent successful result. _inflight dedupes
// concurrent callers so a panel + a post-it hook + a refresh all share one
// vault walk.

let _snapshot: { result: LoadResult; ts: number } | null = null
let _inflight: Promise<LoadResult> | null = null

/** For the next start, which shows it until its own load is there: a copy of everything, so not at each load. */
const snapshotWriter = rareWriteBlock(async () => {
  if (_snapshot) await writePersistedAiActivitySnapshotBlock(CACHE_VERSION, vaultRootKey(), _snapshot.result.sessions)
}, { everyMs: 15 * 60_000, hiddenMs: 5 * 60_000 })

export function getCachedSnapshot(): LoadResult | null {
  return _snapshot?.result ?? null
}

export function clearAiActivitySnapshot(): void {
  _snapshot = null
  _inflight = null
  snapshotWriter.drop()
  resetAiActivityCacheStoreBlock()
  // Drop the device-persisted snapshot too — callers clear when the session
  // sources change, and a stale seed would resurrect excluded sessions for a
  // moment on the next cold launch.
  void clearPersistedAiActivitySnapshotBlock()
}

// Fires after every fresh performLoad completes, so consumers that painted
// from a (possibly stale) persisted seed can adopt the real result silently.
const _snapshotListeners = new Set<() => void>()

export function subscribeAiActivitySnapshotBlock(listener: () => void): () => void {
  _snapshotListeners.add(listener)
  return () => {
    _snapshotListeners.delete(listener)
  }
}

function notifySnapshotListeners(): void {
  for (const listener of [..._snapshotListeners]) {
    try {
      listener()
    } catch {
      // Listener errors must not break the load pipeline.
    }
  }
}

async function runParallel<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T, idx: number) => Promise<R>,
): Promise<R[]> {
  const out: R[] = new Array(items.length)
  let cursor = 0
  async function pull(): Promise<void> {
    while (true) {
      const i = cursor++
      if (i >= items.length) return
      out[i] = await worker(items[i], i)
    }
  }
  const lanes = Array.from({ length: Math.min(concurrency, items.length) }, () => pull())
  await Promise.all(lanes)
  return out
}

interface LoadOptions {
  /** Bypass the in-memory snapshot and force a fresh vault walk. */
  force?: boolean
}

async function performLoad(fs: VaultFS, walked: VaultEntry[] | null = null): Promise<LoadResult> {
  // ── 1. Discover the universe of session files across both source families ──
  // On non-Electron clients (iPhone/web) the native IPC isn't present, so
  // `listNativeAiSessions()` returns []. We still want the cached native
  // sessions (Electron wrote them, iCloud synced them) — handled in step 3
  // by carrying every cached native row through unchanged when the native
  // source isn't available locally.
  const nativeAvailable = nativeAiSourcesAvailable()
  const spawnPatterns = readAiActivitySpawnPatternsBlock()
  const sourcePrefixes = readVaultSessionPrefixesBlock()
  // Only the session folders, not the whole vault (Settings ▸ AI Activity ▸ Session sources)
  const [vaultSessions, nativeEntries, historyText] = await Promise.all([
    walked?.filter(entry => sourcePrefixes.some(prefix => entry.path.startsWith(prefix)))
      ?? walkVaultFoldersBlock(fs, sourcePrefixes, ['.md']),
    listNativeAiSessions(),
    readClaudeHistory(),
  ])

  const cache = await readCache(fs)
  const next: Record<string, ParsedSession> = {}
  const present = new Set<string>()
  let reparsed = 0

  // ── 2. Vault markdown — cached by relative vault path. Chat-export files
  // (chatgpt/grok) can yield several per-sitting windows (`path`, `path#w1`,
  // …) which all share the file's mtime — same sibling-restore scheme as the
  // native step below. ──
  const cachedByVaultFile = new Map<string, ParsedSession[]>()
  for (const [path, sess] of Object.entries(cache.sessions)) {
    if (path.startsWith('native/') || path.startsWith('history/')) continue
    const fileKey = path.split('#', 1)[0]
    const arr = cachedByVaultFile.get(fileKey) ?? []
    arr.push(sess)
    cachedByVaultFile.set(fileKey, arr)
  }
  const vaultToParse: VaultEntry[] = []
  for (const entry of vaultSessions) {
    const cachedWindows = cachedByVaultFile.get(entry.path) ?? []
    const fresh = cachedWindows.length > 0 && cachedWindows.every(s => sameMtimeBlock(s.mtime, entry.mtime))
    if (fresh) {
      for (const s of cachedWindows) {
        present.add(s.path)
        next[s.path] = s
      }
    } else {
      present.add(entry.path)
      vaultToParse.push(entry)
    }
  }
  const vaultParsed = await runParallel(vaultToParse, READ_CONCURRENCY, async entry => {
    try {
      const text = await fs.read(entry.path)
      return parseVaultSessionsBlock({ path: entry.path, text, mtime: entry.mtime })
    } catch {
      return cachedByVaultFile.get(entry.path) ?? []
    }
  })
  for (const windows of vaultParsed) {
    for (const s of windows) {
      present.add(s.path)
      next[s.path] = s
    }
    if (windows.length > 0) reparsed += 1
  }

  // ── 3. Native sessions — cached by `native/<source>/<relPath>` synthetic key.
  // One file can produce multiple window entries (`key`, `key#w1`, `key#w2`, …)
  // when there are long idle gaps. All windows from the same file share an
  // mtime, so on a cache hit we restore every sibling row for that key. ──
  const nativeToParse: typeof nativeEntries = []
  const cachedByFileKey = new Map<string, ParsedSession[]>()
  for (const [path, sess] of Object.entries(cache.sessions)) {
    if (!path.startsWith('native/')) continue
    const fileKey = path.split('#', 1)[0]
    const arr = cachedByFileKey.get(fileKey) ?? []
    arr.push(sess)
    cachedByFileKey.set(fileKey, arr)
  }
  if (!nativeAvailable) {
    // iPhone / web: no native IPC, so we can't list or re-parse native files.
    // Carry every cached native window through unchanged — Electron wrote
    // them, iCloud synced them to us. Without this, the prune step below
    // would treat all native entries as stale and the next writeCache would
    // wipe them from the shared cache, poisoning the next Electron launch.
    for (const [, windows] of cachedByFileKey) {
      for (const s of windows) {
        present.add(s.path)
        next[s.path] = s
      }
    }
  } else {
    for (const entry of nativeEntries) {
      const key = `native/${entry.source}/${entry.relPath}`
      const cachedWindows = cachedByFileKey.get(key) ?? []
      // A Codex row parsed before limit readings existed has no `limitReadings`
      // at all (the parser now always writes the array, empty when the
      // transcript reported none), so its absence marks exactly the rows that
      // need another parse. Deliberately not a CACHE_VERSION bump: that would
      // re-parse every transcript on every device to refresh a few hundred
      // Codex files on the one machine that can read them.
      const fresh =
        cachedWindows.length > 0 &&
        cachedWindows.every(s => sameMtimeBlock(s.mtime, entry.mtime)) &&
        (entry.source !== 'codex' || cachedWindows.every(s => s.limitReadings !== undefined)) &&
        // Same trick for Claude titles: rows parsed before `aiTitle` was read
        // lack the field entirely (the parser now always writes it, `null`
        // when absent), so exactly those re-parse once.
        (entry.source !== 'claude' || cachedWindows.every(s => s.aiTitle !== undefined)) &&
        // And for the Claude spend series (sessionSpendSeriesBlock), absent on
        // rows parsed before it existed. Its prices are baked in at parse time,
        // so a price table change still needs a CACHE_VERSION bump.
        (entry.source !== 'claude' || cachedWindows.every(s => s.spendSeries !== undefined)) &&
        // The user's spawn patterns are an input the mtime cannot see. Rather
        // than re-parse everything when they change, re-parse exactly the files
        // whose verdict flips: the opening prompt rides on window 0 for this.
        (entry.source !== 'claude' || !spawnVerdictFlipped(cachedWindows, spawnPatterns))
      if (fresh) {
        for (const s of cachedWindows) {
          present.add(s.path)
          next[s.path] = s
        }
      } else {
        // Mark the base key present so a later prune step (if any) doesn't drop
        // the file just because its window suffixes haven't been written yet.
        present.add(key)
        nativeToParse.push(entry)
      }
    }
  }
  // Large transcripts are read one at a time (runNativeSessionReads): sixteen big ones at once can exhaust memory.
  const nativeParsed = await runNativeSessionReads(nativeToParse, async entry => {
    const parsed = await loadAndParseNativeAiSession(entry, spawnPatterns)
    if (parsed.length > 0) return parsed
    // Parse failure: fall back to whatever windows we have cached for this file.
    const key = `native/${entry.source}/${entry.relPath}`
    return cachedByFileKey.get(key) ?? []
  })
  for (const windows of nativeParsed) {
    for (const s of windows) {
      present.add(s.path)
      next[s.path] = s
    }
    if (windows.length > 0) reparsed += 1
  }

  // ── 3b. Reconstructed sessions from ~/.claude/history.jsonl. ────────────────
  // The permanent prompt log survives Claude Code's transcript cleanup, so it
  // backfills sessions whose JSONL files were deleted (no tokens — just prompt
  // counts, project, and a rough time window). Parsed fresh on every Electron
  // load (single small file); non-Electron clients carry the cached entries
  // through, same as native. Coverage filtering happens at dedup time below —
  // a history row is dropped whenever a real transcript covers its sessionId.
  if (!nativeAvailable || !historyText) {
    for (const [path, sess] of Object.entries(cache.sessions)) {
      if (!path.startsWith('history/')) continue
      present.add(path)
      next[path] = sess
    }
  } else {
    const historySessions = parseClaudeHistoryBlock(historyText, 0)
    let historyChanged = false
    for (const s of historySessions) {
      present.add(s.path)
      next[s.path] = s
      const cached = cache.sessions[s.path]
      if (!cached || cached.userMsgCount !== s.userMsgCount || cached.endedIso !== s.endedIso) {
        historyChanged = true
      }
    }
    if (historyChanged) reparsed += 1
  }

  // ── 4. Persist the merged cache (raw, pre-dedup). ───────────────────────────
  // Only Electron writes the cache — it's the only client that can actually
  // re-parse native files, so it's the source of truth. iPhone/web stays
  // read-only on the shared cache so it can't drop entries it can't verify.
  const stale = Object.keys(cache.sessions).filter(p => !present.has(p))
  if (nativeAvailable && (reparsed > 0 || stale.length > 0 || Object.keys(cache.sessions).length === 0)) {
    await writeCache(fs, {
      version: CACHE_VERSION,
      sessions: next,
      updatedAt: Math.floor(Date.now() / 1000),
    })
  }

  // ── 4b. Memorization sessions. ──────────────────────────────────────────────
  // Read from the `memorized_sessions` YAML indexed into IndexedDB (the durable
  // source of truth is the notes themselves), tagged source:'memorized'.
  // NOT written to cache.json — read fresh each load, unique ids
  // survive the dedup below.
  const memorizedSessions = await loadMemorizedSessions().catch(() => [])

  // ── 4c. In-app reading/drawing sessions (TS markdown + Excalidraw). ──────────
  // Emitted by the viewers into a durable vault JSONL once a sitting crosses the
  // dwell threshold, tagged source:'reading-md'/'reading-draw'. Like the others,
  // NOT written to cache.json — read fresh each load, unique ids survive dedup.
  const thinkingspaceReadingSessions = await loadThinkingspaceReadingSessions(fs).catch(() => [])

  // ── 4d. User-authored manual sessions (ai-activity/manual-sessions.jsonl). ───
  // Hand-logged time blocks ("painting 4h"); durable, uuid-keyed, read fresh.
  const manualSessions = await loadManualSessions(fs).catch(() => [])

  // ── 5. Dedupe before returning to consumers. ────────────────────────────────
  // For each session id (full UUID for native, 8-char short id for vault),
  // prefer the richer native record when both exist — it has explicit cwd,
  // millisecond timestamps, and the full sessionId.
  // Reconstructed history rows are the lowest-priority source: drop every
  // window of a history session when ANY real (native/vault) record covers the
  // same base sessionId. Mixing windows from a real transcript with leftover
  // history windows would double-count, so coverage is all-or-nothing per id.
  const raw = [
    ...foldSubagentRowsBlock(Object.values(next)),
    ...memorizedSessions,
    ...thinkingspaceReadingSessions,
    ...manualSessions,
  ]
  const coveredFullIds = new Set<string>()
  const coveredShortIds = new Set<string>()
  for (const s of raw) {
    if (s.path.startsWith('history/')) continue
    const base = sessionIdOf(s).split('::', 1)[0]
    if (base.length === 8) coveredShortIds.add(base)
    else coveredFullIds.add(base)
  }
  // A vault copy of a transcript gives way to the transcript, whichever sittings
  // that has: a forked session's own first sitting does not carry the bare id.
  const nativeIds = new Set(raw.filter(s => s.path.startsWith('native/')).map(s => sessionIdOf(s).split('::', 1)[0]))
  const nativeShortIds = new Set([...nativeIds].map(id => id.slice(0, 8)))
  const all = raw.filter(s => {
    if (!s.path.startsWith('history/')) {
      if (s.path.startsWith('native/') || (s.source !== 'claude-code' && s.source !== 'codex')) return true
      const id = sessionIdOf(s)
      return !(id.length === 8 ? nativeShortIds : nativeIds).has(id)
    }
    const base = sessionIdOf(s).split('::', 1)[0]
    if (coveredFullIds.has(base)) return false
    return !coveredShortIds.has(base.slice(0, 8))
  })

  const byId = new Map<string, ParsedSession>()
  for (const s of all) {
    const id = sessionIdOf(s)
    // Normalize vault short ids onto the matching native UUID prefix when
    // we have one, so the same session collapses into one entry.
    const normalizedId = id.length === 8
      ? findUuidByPrefix(all, id) ?? id
      : id
    const existing = byId.get(normalizedId)
    if (!existing) {
      byId.set(normalizedId, s)
      continue
    }
    // Prefer native (path starts with "native/"). If both same type, keep the
    // one with the higher userMsgCount (more complete).
    const existingIsNative = existing.path.startsWith('native/')
    const candidateIsNative = s.path.startsWith('native/')
    if (candidateIsNative && !existingIsNative) {
      byId.set(normalizedId, s)
    } else if (candidateIsNative === existingIsNative && s.userMsgCount > existing.userMsgCount) {
      byId.set(normalizedId, s)
    }
  }

  const sessions = [...byId.values()].sort(
    (a, b) => Date.parse(a.startedIso) - Date.parse(b.startedIso),
  )
  return { sessions, reparsed }
}

function findUuidByPrefix(sessions: ParsedSession[], short: string): string | null {
  for (const s of sessions) {
    const id = sessionIdOf(s)
    if (id.length > 8 && id.startsWith(short)) return id
  }
  return null
}

/** The next quiet moment, or a second from now. */
function startCalmed(): Promise<void> {
  return new Promise(resolve => {
    // WebKit (iOS) has no requestIdleCallback.
    if (typeof requestIdleCallback === 'function') requestIdleCallback(() => resolve(), { timeout: 1000 })
    else setTimeout(resolve, 300)
  })
}

/**
 * Load all session activity from the vault, using both an in-memory snapshot
 * and the on-disk JSON cache. Safe to call from many hooks at once — concurrent
 * callers share one in-flight load.
 */
export async function loadAiActivity(
  fs: VaultFS,
  options: LoadOptions = {},
): Promise<LoadResult> {
  const { force = false } = options

  if (!force && _snapshot) {
    const age = Date.now() - _snapshot.ts
    if (age < MEM_TTL_MS) return _snapshot.result
  }

  if (!force && _inflight) return _inflight

  if (force) {
    _snapshot = null
    _inflight = null
  }

  const hadSnapshot = _snapshot != null

  // At a start the files come from the list its sync makes. Something from the last visit is shown at
  // once (below), and then the real load also waits until the start has calmed down.
  const lastVisit = !force && !hadSnapshot
    ? readPersistedAiActivitySnapshotBlock(CACHE_VERSION, vaultRootKey()).catch(() => null)
    : null
  const promise = (async () => {
    if (!lastVisit) return performLoad(fs)
    if (await lastVisit) await startCalmed()
    return performLoad(fs, await walkedNotesBlock())
  })().then(result => {
    setWakingTimesBlock(wakingTimesBlock(writingSpansBlock(result.sessions)))
    _snapshot = { result, ts: Date.now() }
    _inflight = null
    void snapshotWriter.ask()
    notifySnapshotListeners()
    return result
  }).catch(err => {
    _inflight = null
    throw err
  })

  _inflight = promise

  // Cold start (nothing in memory yet, e.g. a fresh WKWebView after iOS killed
  // the app): paint immediately from the device-persisted snapshot while the
  // full load above follows in the background. The `ts: 0` marks the seed stale,
  // so the next call still awaits the real load; subscribers are notified when
  // it lands.
  if (lastVisit) {
    const persisted = await lastVisit
    if (persisted && !_snapshot) {
      const seeded: LoadResult = { sessions: persisted, reparsed: 0 }
      setWakingTimesBlock(wakingTimesBlock(writingSpansBlock(persisted)))
      _snapshot = { result: seeded, ts: 0 }
      // The background load's rejection is surfaced to any caller awaiting
      // _inflight; this seed path just must not leave it unhandled.
      void promise.catch(() => {})
      return seeded
    }
  }

  return promise
}
