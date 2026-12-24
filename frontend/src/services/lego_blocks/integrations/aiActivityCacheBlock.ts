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
import type { ParsedSession } from '@/services/lego_blocks/units/aiActivityParserBlock'
import { setWakingTimesBlock, wakingTimesBlock, writingSpansBlock } from '@/services/lego_blocks/units/wakingDayBlock'
import { nativeAiSourcesAvailable } from '@/services/lego_blocks/integrations/nativeAiSessionsBlock'
import { gatherAiSessionsBlock } from '@/services/lego_blocks/integrations/aiActivityGatherBlock'
import { oneRecordPerSessionBlock } from '@/services/lego_blocks/units/aiActivityOneRecordBlock'
import { foldSubagentRowsBlock } from '@/services/lego_blocks/units/aiActivitySubagentRowsBlock'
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

interface LoadOptions {
  /** Bypass the in-memory snapshot and force a fresh vault walk. */
  force?: boolean
}

async function performLoad(fs: VaultFS, walked: VaultEntry[] | null = null): Promise<LoadResult> {
  const { next, present, reparsed, nativeAvailable, cached } = await gatherAiSessionsBlock(fs, walked, async () => (await readCache(fs)).sessions)

  // ── Persist the merged cache (raw, pre-dedup). ───────────────────────────
  // Only Electron writes the cache — it's the only client that can actually
  // re-parse native files, so it's the source of truth. iPhone/web stays
  // read-only on the shared cache so it can't drop entries it can't verify.
  const stale = Object.keys(cached).filter(p => !present.has(p))
  if (nativeAvailable && (reparsed > 0 || stale.length > 0 || Object.keys(cached).length === 0)) {
    await writeCache(fs, {
      version: CACHE_VERSION,
      sessions: next,
      updatedAt: Math.floor(Date.now() / 1000),
    })
  }

  // ── Memorization sessions. ──────────────────────────────────────────────
  // Read from the `memorized_sessions` YAML indexed into IndexedDB (the durable
  // source of truth is the notes themselves), tagged source:'memorized'.
  // NOT written to cache.json — read fresh each load, unique ids
  // survive the dedup below.
  const memorizedSessions = await loadMemorizedSessions().catch(() => [])

  // ── In-app reading/drawing sessions (TS markdown + Excalidraw). ──────────
  // Emitted by the viewers into a durable vault JSONL once a sitting crosses the
  // dwell threshold, tagged source:'reading-md'/'reading-draw'. Like the others,
  // NOT written to cache.json — read fresh each load, unique ids survive dedup.
  const thinkingspaceReadingSessions = await loadThinkingspaceReadingSessions(fs).catch(() => [])

  // ── User-authored manual sessions (ai-activity/manual-sessions.jsonl). ───
  // Hand-logged time blocks ("painting 4h"); durable, uuid-keyed, read fresh.
  const manualSessions = await loadManualSessions(fs).catch(() => [])

  const sessions = oneRecordPerSessionBlock([
    ...foldSubagentRowsBlock(Object.values(next)),
    ...memorizedSessions,
    ...thinkingspaceReadingSessions,
    ...manualSessions,
  ])
  return { sessions, reparsed }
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
  const promise: Promise<LoadResult> = (async () => {
    if (!lastVisit) return performLoad(fs)
    if (await lastVisit) await startCalmed()
    return performLoad(fs, await walkedNotesBlock())
  })().then((result): LoadResult | Promise<LoadResult> => {
    // The sources changed while it ran (or a newer load was asked for): what it found is not what there is now.
    if (_inflight !== promise) return _inflight ?? loadAiActivity(fs)
    setWakingTimesBlock(wakingTimesBlock(writingSpansBlock(result.sessions)))
    _snapshot = { result, ts: Date.now() }
    _inflight = null
    void snapshotWriter.ask()
    notifySnapshotListeners()
    return result
  }).catch(err => {
    if (_inflight === promise) _inflight = null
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
    if (persisted && !_snapshot && _inflight === promise) {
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
