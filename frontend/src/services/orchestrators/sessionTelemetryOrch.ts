// Session-telemetry workflow — resolves every recent vault-touching AI session
// into explorer-ready telemetry: which files each one created vs edited, the
// folders above them, and the counts for the strip over the file tree, plus a
// combined view across all of them (several agents usually run at once).
// Created-vs-edited comes from each file's ctime falling inside the session
// span, so no parser or cache-shape change is needed. Snapshot + in-flight
// dedupe mirror vaultGraphOrch; the snapshot also preserves object identity
// across reloads when nothing changed, so polling hooks don't re-render for free.
//
// Live: the AI Activity snapshot is up to 5 minutes old, and forcing it would
// walk the whole vault and rewrite its cache file into iCloud on every save.
// Instead, each load reads on in the native transcripts that grew, from where
// it stopped the last time, and
// an external vault write (an agent saving a note) triggers a load, so the
// strip follows the agent within a couple of seconds. Event-driven: no timer
// runs unless the vault actually changes (Energy contract).

import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { getStoredVaultRoot } from '@/services/lego_blocks/units/storageKeyBlock'
import { selectRecentVaultSessionsBlock, SESSION_TELEMETRY_MAX_AGE_MS } from '@/services/lego_blocks/integrations/sessionTelemetryBlock'
import {
  listNativeAiSessions,
  followTranscriptBlock,
  runNativeSessionReads,
  nativeAiSourcesAvailable,
  type TranscriptFollowerBlock,
} from '@/services/lego_blocks/integrations/nativeAiSessionsBlock'
import { subscribeExternalVaultChangesBlock } from '@/services/lego_blocks/integrations/vaultExternalChangeBlock'
import type { ParsedSession } from '@/services/lego_blocks/units/aiActivityParserBlock'

export type SessionTouch = 'created' | 'edited'

/** What the explorer paints: dots, folder dots, counts, filter set. */
export interface SessionTelemetryView {
  /** Vault-relative file → how the session(s) touched it. */
  files: ReadonlyMap<string, SessionTouch>
  /** Every ancestor folder of a touched file (vault-relative; root excluded). */
  folders: ReadonlySet<string>
  createdCount: number
  editedCount: number
}

export interface SessionTelemetrySession extends SessionTelemetryView {
  /** Base transcript key — identity of "the session" the dots describe. */
  sessionKey: string
  topic: string
  source: string
  /** The session's project as AI Activity files it (e.g. "sfresearch"). */
  project: string
  startedMs: number
  endedMs: number
}

export interface SessionTelemetry {
  /** Recent sessions that still have touched files on disk, most recently active first. */
  sessions: SessionTelemetrySession[]
  /** Union of every session — a file any session created counts as created. */
  all: SessionTelemetryView
}

/** Saves land shortly after tool calls; ctime gets the same slack the graph
 *  gives session windows. */
const CTIME_SLACK_MS = 5 * 60_000

const SNAPSHOT_TTL_MS = 60_000

let _snapshot: { value: SessionTelemetry | null; ts: number } | null = null
let _inflight: Promise<SessionTelemetry | null> | null = null

function sameTelemetry(a: SessionTelemetry | null, b: SessionTelemetry | null): boolean {
  if (a === null || b === null) return a === b
  if (a.sessions.length !== b.sessions.length) return false
  return a.sessions.every((sa, i) => {
    const sb = b.sessions[i]
    if (sa.sessionKey !== sb.sessionKey || sa.endedMs !== sb.endedMs || sa.files.size !== sb.files.size) {
      return false
    }
    for (const [path, kind] of sb.files) {
      if (sa.files.get(path) !== kind) return false
    }
    return true
  })
}

function buildView(files: Map<string, SessionTouch>): SessionTelemetryView {
  const folders = new Set<string>()
  let createdCount = 0
  for (const [rel, kind] of files) {
    if (kind === 'created') createdCount++
    let dir = rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/')) : ''
    while (dir) {
      folders.add(dir)
      const cut = dir.lastIndexOf('/')
      dir = cut > 0 ? dir.slice(0, cut) : ''
    }
  }
  return { files, folders, createdCount, editedCount: files.size - createdCount }
}

/** A follower keeps what it has read; started again this often, so that what has left the window goes. */
const FOLLOW_ANEW_MS = 60 * 60_000

/** Each recent transcript as far as it was read, keyed by `native/<source>/<relPath>`. */
const _tails = new Map<string, { state: string; sinceMs: number; follower: TranscriptFollowerBlock; sessions: ParsedSession[] }>()

/**
 * The sessions active within telemetry's window, read from the transcripts themselves: each one's lines inside
 * the window, and after that only what was added to it, so a quiet vault costs one directory listing.
 */
async function readRecentSessions(nowMs: number): Promise<ParsedSession[]> {
  if (!nativeAiSourcesAvailable()) return []
  const cutoffMs = nowMs - SESSION_TELEMETRY_MAX_AGE_MS
  const listed = await listNativeAiSessions().catch(() => null)
  // Not listed just now: what was read of them before still holds.
  if (!listed) return [..._tails.values()].flatMap(item => item.sessions)
  const entries = listed.filter(e => e.mtime >= cutoffMs / 1000)
  const live = new Set<string>()
  await runNativeSessionReads(entries, async (entry) => {
    const key = `native/${entry.source}/${entry.relPath}`
    const state = `${Math.floor(entry.mtime)} ${entry.size}`
    live.add(key)
    const before = _tails.get(key)
    if (before?.state === state) return
    // Never the whole transcript, which for busy sessions (100 MB) crashed the app (2026-12-04).
    const known = before && cutoffMs - before.sinceMs < FOLLOW_ANEW_MS ? before : null
    const sinceMs = known?.sinceMs ?? cutoffMs
    const follower = known?.follower ?? followTranscriptBlock(entry.source, entry.relPath, sinceMs)
    if (!follower) return
    try {
      const sessions = await follower.read(entry)
      // A failed parse keeps the last good one rather than blanking the session.
      _tails.set(key, { state, sinceMs, follower, sessions: sessions.length > 0 || !before ? sessions : before.sessions })
    } catch {
      // Unreadable now: keep what was read before, and start over the next time.
      if (before) _tails.set(key, { ...before, state: '', sinceMs: 0 })
    }
  })
  for (const key of _tails.keys()) if (!live.has(key)) _tails.delete(key)
  return [..._tails.values()].flatMap(item => item.sessions)
}

async function performLoad(): Promise<SessionTelemetry | null> {
  const vaultRoot = getStoredVaultRoot() ?? ''
  if (!vaultRoot) return null
  const fs = getVaultFS()
  const nowMs = Date.now()
  // From the transcripts' tails directly, not the AI Activity snapshot (Anurag, 2026-12-04).
  const sessions = await readRecentSessions(nowMs)
  const recent = selectRecentVaultSessionsBlock(sessions, vaultRoot, nowMs)
  if (recent.length === 0) return null

  // Concurrent sessions often touch the same notes — stat each path once.
  // Null = gone or a directory: no row left to mark.
  const ctimes = new Map<string, Promise<number | null>>()
  const ctimeOf = (rel: string): Promise<number | null> => {
    let pending = ctimes.get(rel)
    if (!pending) {
      pending = fs.stat(rel).then(
        stat => (stat.isDirectory ? null : (stat.ctime ?? 0) * 1000),
        () => null,
      )
      ctimes.set(rel, pending)
    }
    return pending
  }

  const resolved = await Promise.all(
    recent.map(async (session): Promise<SessionTelemetrySession | null> => {
      const files = new Map<string, SessionTouch>()
      await Promise.all(
        session.relPaths.map(async rel => {
          const ctimeMs = await ctimeOf(rel)
          if (ctimeMs === null) return
          const created =
            ctimeMs >= session.startedMs - CTIME_SLACK_MS && ctimeMs <= session.endedMs + CTIME_SLACK_MS
          files.set(rel, created ? 'created' : 'edited')
        }),
      )
      if (files.size === 0) return null
      return {
        sessionKey: session.sessionKey,
        topic: session.topic,
        source: session.source,
        project: session.project,
        startedMs: session.startedMs,
        endedMs: session.endedMs,
        ...buildView(files),
      }
    }),
  )
  const live = resolved.filter((s): s is SessionTelemetrySession => s !== null)
  if (live.length === 0) return null

  const union = new Map<string, SessionTouch>()
  for (const session of live) {
    for (const [rel, kind] of session.files) {
      if (kind === 'created' || !union.has(rel)) union.set(rel, kind)
    }
  }

  return { sessions: live, all: buildView(union) }
}

/** One load asked for while another runs, which may have listed the transcripts before the change. */
let _next: Promise<SessionTelemetry | null> | null = null

function startLoad(): Promise<SessionTelemetry | null> {
  const load = performLoad()
    .then(value => {
      const previous = _snapshot?.value ?? null
      const next = sameTelemetry(previous, value) ? previous : value
      _snapshot = { value: next, ts: Date.now() }
      return next
    })
    .finally(() => { _inflight = null })
  _inflight = load
  return load
}

/**
 * Recent-session telemetry for the explorer (dots + count strip). Null when no
 * recent session wrote into the vault. Safe to poll — never two loads at the
 * same time, and an unchanged result keeps its previous object identity.
 */
export function loadSessionTelemetry(
  { force = false }: { force?: boolean } = {},
): Promise<SessionTelemetry | null> {
  if (!force && _snapshot && Date.now() - _snapshot.ts < SNAPSHOT_TTL_MS) return Promise.resolve(_snapshot.value)
  if (!_inflight) return startLoad()
  if (!force) return _inflight
  _next ??= _inflight.catch(() => null).then(() => { _next = null; return startLoad() })
  return _next
}

// ── Live updates ─────────────────────────────────────────────────────────────

/** Collapses an agent's burst of saves into one load. */
const CHANGE_DEBOUNCE_MS = 1_500
/** A save can land a beat before its tool call is flushed to the transcript;
 *  one follow-up load catches a write the first one could not yet attribute. */
const CHANGE_FOLLOWUP_MS = 5_000

type TelemetryListener = (value: SessionTelemetry | null) => void
/** Each listener, and whether anyone sees what it shows. */
const _listeners = new Map<TelemetryListener, () => boolean>()
/** Something changed while nobody saw it. */
let _isBehind = false
let _unsubscribeVault: (() => void) | null = null
let _debounceTimer: ReturnType<typeof setTimeout> | null = null
let _followupTimer: ReturnType<typeof setTimeout> | null = null

function publish(): void {
  _isBehind = ![..._listeners.values()].some(isSeen => isSeen())
  if (_isBehind) return
  void loadSessionTelemetry({ force: true })
    .then(value => { for (const listener of _listeners.keys()) listener(value) })
    .catch(() => undefined)
}

/** Back on screen: look now if something changed meanwhile. */
export function catchUpSessionTelemetry(): void {
  if (_isBehind) publish()
}

function onVaultChange(): void {
  if (_debounceTimer !== null) clearTimeout(_debounceTimer)
  if (_followupTimer !== null) clearTimeout(_followupTimer)
  _debounceTimer = setTimeout(() => {
    _debounceTimer = null
    publish()
    _followupTimer = setTimeout(() => {
      _followupTimer = null
      publish()
    }, CHANGE_FOLLOWUP_MS)
  }, CHANGE_DEBOUNCE_MS)
}

/**
 * Push telemetry to `listener` whenever something outside the app writes into
 * the vault. While `isSeen` says no for every listener nothing is read; what was
 * missed comes with `catchUpSessionTelemetry`. One vault subscription is shared
 * by every listener and released with the last one.
 */
export function subscribeSessionTelemetry(listener: TelemetryListener, isSeen: () => boolean = () => true): () => void {
  _listeners.set(listener, isSeen)
  if (!_unsubscribeVault) _unsubscribeVault = subscribeExternalVaultChangesBlock(onVaultChange)
  return () => {
    _listeners.delete(listener)
    if (_listeners.size > 0) return
    _unsubscribeVault?.()
    _unsubscribeVault = null
    if (_debounceTimer !== null) clearTimeout(_debounceTimer)
    if (_followupTimer !== null) clearTimeout(_followupTimer)
    _debounceTimer = null
    _followupTimer = null
  }
}
