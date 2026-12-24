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
  /** The transcript's sessions as it stands now. Not twice at the same time. */
  read: (entry: NativeListEntry) => Promise<ParsedSession[]>
}

/**
 * Follows a transcript that grows: the first read takes its lines from `sinceMs` on (16 MB back at most), every
 * later one only what was written since. Thirty busy sessions were each read again up to 16 MB back on every
 * change (2026-12-24). A file that became shorter, or was written anew, is started over. Null where the
 * platform can't read a piece, so the caller skips it rather than falling back to a full read.
 */
export function followTranscriptBlock(source: NativeSource, relPath: string, sinceMs: number): TranscriptFollowerBlock | null {
  const readPiece = getApi()?.nativeAiSessionReadPiece
  if (!readPiece) return null
  let env = { source, relPath, mtime: 0 }
  let parse = startNativeAiSessionParseBlock(env)
  /** Up to here every line was taken; null before the first read. */
  let offset: number | null = null
  let isInWindow = false

  /** False when what stands at `offset` is not the start of a line: another file now. */
  const readOn = async (size: number): Promise<boolean> => {
    let isCutLine = false
    if (offset === null) {
      offset = Math.max(0, size - MAX_FOLLOW_BYTES)
      isCutLine = offset > 0
    } else if (size < offset) return false
    for (let isMore = true; isMore;) {
      const { text, next }: { text: string; next: number | null } = await readPiece(source, relPath, offset)
      if (text && !isCutLine && !text.startsWith('{')) return false
      const lines = text.split('\n')
      // A line still being written is taken whole the next time.
      const isWhole = lines.pop() === ''
      if (isCutLine) lines.shift()
      isCutLine = false
      for (const line of lines) {
        isInWindow ||= Date.parse(LINE_TIME.exec(line.slice(0, 4000))?.[1] ?? '') >= sinceMs
        if (isInWindow) parse.line(line)
      }
      if (next !== null) offset = next
      else if (isWhole) offset += new TextEncoder().encode(text).length
      isMore = next !== null
    }
    return true
  }

  return {
    async read(entry) {
      if (!await readOn(entry.size)) {
        env = { source, relPath, mtime: 0 }
        parse = startNativeAiSessionParseBlock(env)
        offset = null
        isInWindow = false
        await readOn(entry.size)
      }
      env.mtime = entry.mtime
      return parse.finish()
    },
  }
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
