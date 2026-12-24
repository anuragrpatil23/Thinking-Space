// Renderer-side wrapper for the native AI session IPCs (Electron-only).
//
// On non-Electron platforms (iOS/web) the IPCs aren't present and we return
// an empty list rather than erroring — the activity panel falls back to the
// vault markdown source only.

import {
  parseNativeAiSession,
  startNativeAiSessionParseBlock,
  type NativeSource,
} from '@/services/lego_blocks/units/nativeAiSessionParserBlock'
import type { ParsedSession } from '@/services/lego_blocks/units/aiActivityParserBlock'

interface NativeListEntry {
  source: NativeSource
  relPath: string
  mtime: number
  size: number
}

export interface NativeAiSessionRoots {
  /** Effective root per source (override or default). */
  claude: string
  codex: string
  /** Built-in defaults, so the UI can show/reset them. */
  claudeDefault: string
  codexDefault: string
}

interface NativeApi {
  nativeAiSessionsList?: () => Promise<NativeListEntry[]>
  nativeAiSessionRead?: (source: NativeSource, relPath: string) => Promise<string>
  nativeAiSessionReadSince?: (source: NativeSource, relPath: string, sinceMs: number) => Promise<string>
  nativeAiSessionReadPiece?: (source: NativeSource, relPath: string, offset: number) => Promise<{ text: string; next: number | null }>
  nativeAiSessionReadBetween?: (source: NativeSource, relPath: string, startMs: number, endMs: number) => Promise<string>
  nativeAiSessionsGetRoots?: () => Promise<NativeAiSessionRoots>
  nativeAiSessionsSetRoots?: (
    roots: Partial<Record<NativeSource, string | null>>,
  ) => Promise<NativeAiSessionRoots>
  nativeAiClaudeHistoryRead?: () => Promise<string>
}

function getApi(): NativeApi | null {
  if (typeof window === 'undefined') return null
  const api = (window as unknown as { electronAPI?: NativeApi }).electronAPI
  if (!api) return null
  if (!api.nativeAiSessionsList || !api.nativeAiSessionRead) return null
  return api
}

export function nativeAiSourcesAvailable(): boolean {
  return getApi() !== null
}

/** Where the native session stores are read from. Null on non-Electron clients. */
export async function getNativeAiSessionRoots(): Promise<NativeAiSessionRoots | null> {
  const api = getApi()
  if (!api?.nativeAiSessionsGetRoots) return null
  try {
    return await api.nativeAiSessionsGetRoots()
  } catch {
    return null
  }
}

/** Re-point a native session store. Pass null/'' to reset a source to its default. */
export async function setNativeAiSessionRoots(
  roots: Partial<Record<NativeSource, string | null>>,
): Promise<NativeAiSessionRoots> {
  const api = getApi()
  if (!api?.nativeAiSessionsSetRoots) {
    throw new Error('Native AI session API not available on this platform')
  }
  return api.nativeAiSessionsSetRoots(roots)
}

export async function listNativeAiSessions(): Promise<NativeListEntry[]> {
  const api = getApi()
  if (!api) return []
  try {
    return (await api.nativeAiSessionsList!()) ?? []
  } catch {
    return []
  }
}

/** Claude Code's permanent prompt log (`~/.claude/history.jsonl`). Returns ''
 *  on non-Electron clients or when the file is missing. */
export async function readClaudeHistory(): Promise<string> {
  const api = getApi()
  if (!api?.nativeAiClaudeHistoryRead) return ''
  try {
    return (await api.nativeAiClaudeHistoryRead()) ?? ''
  } catch {
    return ''
  }
}

export async function readNativeAiSession(
  source: NativeSource,
  relPath: string,
): Promise<string> {
  const api = getApi()
  if (!api) throw new Error('Native AI session API not available on this platform')
  return api.nativeAiSessionRead!(source, relPath)
}

/** How far back a follower starts, whatever its window: a session writing enormous amounts can't fill memory. */
const MAX_FOLLOW_BYTES = 16 * 1024 * 1024
const LINE_TIME = /"timestamp":"([^"]+)"/

export interface TranscriptFollowerBlock {
  /** The transcript's sessions as it stands now. */
  read: (entry: NativeListEntry) => Promise<ParsedSession[]>
}

const isJson = (text: string): boolean => { try { JSON.parse(text); return true } catch { return false } }

/**
 * Follows a transcript that grows: the first read takes its lines from `sinceMs` on (16 MB back at most), or
 * the whole of it when that is null, every later one only what was written since. Thirty busy sessions were
 * each read again on every change (2026-12-24). It gives what a whole read gives. A file that became shorter,
 * or was written anew, is started over. Null where the platform can't read a piece, so the caller decides
 * whether a full read is worth it.
 */
export function followTranscriptBlock(
  source: NativeSource,
  relPath: string,
  sinceMs: number | null,
  spawnKickoffPatterns: readonly string[] = [],
): TranscriptFollowerBlock | null {
  const readPiece = getApi()?.nativeAiSessionReadPiece
  if (!readPiece) return null
  const begin = () => {
    const env = { source, relPath, mtime: 0, spawnKickoffPatterns }
    /** `offset`: up to here every line was taken; null before the first read. */
    return { env, parse: startNativeAiSessionParseBlock(env), offset: null as number | null, isInWindow: sinceMs === null }
  }
  let at = begin()

  /** False when what stands at `offset` is not the start of a line: another file now. */
  const readOn = async (size: number): Promise<boolean> => {
    let isCutLine = false
    let offset = at.offset
    if (offset === null) {
      offset = sinceMs === null ? 0 : Math.max(0, size - MAX_FOLLOW_BYTES)
      isCutLine = offset > 0
    } else if (size < offset) return false
    const isGoingOn = offset > 0
    const take = (line: string) => {
      at.isInWindow ||= Date.parse(LINE_TIME.exec(line.slice(0, 4000))?.[1] ?? '') >= (sinceMs ?? 0)
      if (at.isInWindow) at.parse.line(line)
    }
    for (let isMore = true; isMore;) {
      const { text, next }: { text: string; next: number | null } = await readPiece(source, relPath, offset)
      if (isGoingOn && !isCutLine && text && !/^\n?\{/.test(text)) return false
      const lines = text.split('\n')
      const last = lines.pop() ?? ''
      if (isCutLine) lines.shift()
      isCutLine = false
      for (const line of lines) take(line)
      isMore = next !== null
      if (next !== null) offset = next
      else {
        // A line still being written is taken whole the next time; a finished one can lack its line end.
        const isDone = last === '' || isJson(last)
        if (isDone && last) take(last)
        offset += new TextEncoder().encode(isDone ? text : text.slice(0, text.length - last.length)).length
      }
      at.offset = offset
    }
    return true
  }

  // One read after another, whoever asks: two at once would take the same lines twice.
  let turn: Promise<unknown> = Promise.resolve()
  return {
    read(entry) {
      const mine = turn.then(async () => {
        if (!await readOn(entry.size)) {
          at = begin()
          await readOn(entry.size)
        }
        at.env.mtime = entry.mtime
        return at.parse.finish()
      })
      turn = mine.catch(() => { at = begin() })
      return mine
    },
  }
}

/** A transcript written to this lately is followed, so that the next load reads only what is new in it. */
const FOLLOWED_FOR_MS = 60 * 60_000
const followed = new Map<string, { patterns: string; mtime: number; follower: TranscriptFollowerBlock }>()

function followerOf(entry: NativeListEntry, spawnKickoffPatterns: readonly string[]): TranscriptFollowerBlock | null {
  const since = (Date.now() - FOLLOWED_FOR_MS) / 1000
  for (const [key, { mtime }] of followed) if (mtime < since) followed.delete(key)
  if (entry.mtime < since) return null
  const key = `${entry.source}/${entry.relPath}`
  const patterns = JSON.stringify(spawnKickoffPatterns)
  const known = followed.get(key)
  const follower = known?.patterns === patterns ? known.follower : followTranscriptBlock(entry.source, entry.relPath, null, spawnKickoffPatterns)
  if (follower) followed.set(key, { patterns, mtime: entry.mtime, follower })
  return follower
}

/**
 * Convenience: read + parse a single native session. Returns one entry per
 * activity window — a long idle gap inside one transcript splits into multiple
 * ParsedSession rows (`path`, `path#w1`, ...). Returns [] for unparseable files
 * so the caller can keep going through the batch.
 */
export async function loadAndParseNativeAiSession(
  entry: NativeListEntry,
  spawnKickoffPatterns: readonly string[] = [],
): Promise<ParsedSession[]> {
  try {
    // A piece at a time where the platform can: a whole 350 MB transcript was ~700 MB as one string here,
    // with the parse itself adding ~40 MB. Fed the same lines, the parse gives the same answer.
    const api = getApi()
    const follower = followerOf(entry, spawnKickoffPatterns)
    if (follower) return await follower.read(entry)
    if (api?.nativeAiSessionReadPiece) {
      const parse = startNativeAiSessionParseBlock({ source: entry.source, relPath: entry.relPath, mtime: entry.mtime, spawnKickoffPatterns })
      let offset: number | null = 0
      while (offset !== null) {
        const piece: { text: string; next: number | null } = await api.nativeAiSessionReadPiece(entry.source, entry.relPath, offset)
        for (const raw of piece.text.split('\n')) parse.line(raw)
        offset = piece.next
      }
      return parse.finish()
    }
    const text = await readNativeAiSession(entry.source, entry.relPath)
    return parseNativeAiSession({
      source: entry.source,
      relPath: entry.relPath,
      mtime: entry.mtime,
      text,
      spawnKickoffPatterns,
    })
  } catch {
    return []
  }
}

/** A transcript past this size is read on its own: several at once once crashed the app (2026-12-04). */
const LARGE_TRANSCRIPT_BYTES = 20 * 1024 * 1024
const SMALL_READ_CONCURRENCY = 16

/**
 * Read native transcripts without holding many large ones at once. Each read is the whole file as a string in
 * main, and again in the renderer, so 28 transcripts over 30 MB read together (2 GB) ran main out of memory at
 * startup. Small files go in parallel; a large one waits until no other read is in flight, and runs alone.
 * Results come back in the order given.
 */
export async function runNativeSessionReads<R>(
  entries: NativeListEntry[],
  worker: (entry: NativeListEntry) => Promise<R>,
): Promise<R[]> {
  const out: R[] = new Array(entries.length)
  const small = entries.map((entry, index) => ({ entry, index })).filter(item => item.entry.size < LARGE_TRANSCRIPT_BYTES)
  const large = entries.map((entry, index) => ({ entry, index })).filter(item => item.entry.size >= LARGE_TRANSCRIPT_BYTES)
  let cursor = 0
  const lane = async (): Promise<void> => {
    while (cursor < small.length) {
      const item = small[cursor++]
      out[item.index] = await worker(item.entry)
    }
  }
  await Promise.all(Array.from({ length: Math.min(SMALL_READ_CONCURRENCY, small.length) }, () => lane()))
  for (const item of large) out[item.index] = await worker(item.entry)
  return out
}

/** One sitting's lines (`startMs` to `endMs`), found by the lines' timestamps, never the whole file. Where the
 *  platform can't do this the whole transcript is read, as before. */
export async function readNativeAiSessionBetween(source: NativeSource, relPath: string, startMs: number, endMs: number): Promise<string> {
  const api = getApi()
  if (api?.nativeAiSessionReadBetween && Number.isFinite(startMs)) return api.nativeAiSessionReadBetween(source, relPath, startMs, Number.isFinite(endMs) ? endMs : Date.now())
  return readNativeAiSession(source, relPath)
}
