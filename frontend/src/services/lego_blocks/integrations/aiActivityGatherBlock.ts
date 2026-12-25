// Every session file there is, read again only where it changed: the vault's session notes, this Mac's
// transcripts, and what Claude's prompt log still knows. `aiActivityCacheBlock` keeps the result.

import type { VaultFS, VaultEntry } from '@/services/lego_blocks/integrations/fsBlock'
import { walkVaultFoldersBlock } from '@/services/lego_blocks/integrations/walkVaultFoldersBlock'
import { parseVaultSessionsBlock, type ParsedSession } from '@/services/lego_blocks/units/aiActivityParserBlock'
import {
  listNativeAiSessions,
  loadAndParseNativeAiSession,
  runNativeSessionReads,
  nativeAiSourcesAvailable,
  readClaudeHistory,
} from '@/services/lego_blocks/integrations/nativeAiSessionsBlock'
import { parseClaudeHistoryBlock } from '@/services/lego_blocks/units/claudeHistoryParserBlock'
import { readVaultSessionPrefixesBlock } from '@/services/lego_blocks/units/aiActivitySourcesBlock'
import { readAiActivitySpawnPatternsBlock } from '@/services/lego_blocks/units/aiActivitySpawnPatternsBlock'
import { isSpawnedKickoffBlock } from '@/services/lego_blocks/units/sessionAuthorshipBlock'

type Rows = Record<string, ParsedSession>
type NativeEntry = Awaited<ReturnType<typeof listNativeAiSessions>>[number]

/** The rows so far, by path; which paths there still are; and how many files were read again. */
interface GatheredSessionsBlock {
  next: Rows
  present: Set<string>
  reparsed: number
}

/** Max concurrent fs.read calls when re-parsing changed sessions. */
const READ_CONCURRENCY = 16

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

function keepRows({ next, present }: GatheredSessionsBlock, rows: ParsedSession[]) {
  for (const s of rows) {
    present.add(s.path)
    next[s.path] = s
  }
}

/** The cached rows by the file they came from: one file can hold several sittings (`path`, `path#w1`, …). */
function cachedByFile(cached: Rows, isMine: (path: string) => boolean): Map<string, ParsedSession[]> {
  const byFile = new Map<string, ParsedSession[]>()
  for (const [path, sess] of Object.entries(cached)) {
    if (!isMine(path)) continue
    const fileKey = path.split('#', 1)[0]
    const arr = byFile.get(fileKey) ?? []
    arr.push(sess)
    byFile.set(fileKey, arr)
  }
  return byFile
}

/**
 * Vault markdown — cached by relative vault path. Chat-export files
 * (chatgpt/grok) can yield several per-sitting windows (`path`, `path#w1`,
 * …) which all share the file's mtime — same sibling-restore scheme as
 * `gatherTranscripts`.
 */
async function gatherVaultNotes(fs: VaultFS, vaultSessions: VaultEntry[], cached: Rows, gathered: GatheredSessionsBlock) {
  const cachedByVaultFile = cachedByFile(cached, path => !path.startsWith('native/') && !path.startsWith('history/'))
  const vaultToParse: VaultEntry[] = []
  for (const entry of vaultSessions) {
    const cachedWindows = cachedByVaultFile.get(entry.path) ?? []
    const fresh = cachedWindows.length > 0 && cachedWindows.every(s => sameMtimeBlock(s.mtime, entry.mtime))
    if (fresh) {
      keepRows(gathered, cachedWindows)
    } else {
      gathered.present.add(entry.path)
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
    keepRows(gathered, windows)
    if (windows.length > 0) gathered.reparsed += 1
  }
}

/** Whether the cached rows of a transcript still stand: the file is unchanged, and they hold every field that is read now. */
function isFresh(entry: NativeEntry, cachedWindows: ParsedSession[], spawnPatterns: readonly string[]): boolean {
  // A Codex row parsed before limit readings existed has no `limitReadings`
  // at all (the parser now always writes the array, empty when the
  // transcript reported none), so its absence marks exactly the rows that
  // need another parse. Deliberately not a CACHE_VERSION bump: that would
  // re-parse every transcript on every device to refresh a few hundred
  // Codex files on the one machine that can read them.
  return (
    cachedWindows.length > 0 &&
    cachedWindows.every(s => sameMtimeBlock(s.mtime, entry.mtime)) &&
    (entry.source !== 'codex' || cachedWindows.every(s => s.limitReadings !== undefined && s.isCountedThrough)) &&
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
  )
}

/**
 * Native sessions — cached by `native/<source>/<relPath>` synthetic key.
 * One file can produce multiple window entries (`key`, `key#w1`, `key#w2`, …)
 * when there are long idle gaps. All windows from the same file share an
 * mtime, so on a cache hit we restore every sibling row for that key.
 */
async function gatherTranscripts(nativeEntries: NativeEntry[] | null, cached: Rows, gathered: GatheredSessionsBlock) {
  const spawnPatterns = readAiActivitySpawnPatternsBlock()
  const cachedByFileKey = cachedByFile(cached, path => path.startsWith('native/'))
  if (nativeEntries === null) {
    // iPhone / web: no native IPC, so we can't list or re-parse native files. Or the listing failed just now.
    // Carry every cached native window through unchanged — Electron wrote
    // them, iCloud synced them to us. Without this, `performLoad`'s prune step
    // would treat all native entries as stale and the next writeCache would
    // wipe them from the shared cache, poisoning the next Electron launch.
    for (const [, windows] of cachedByFileKey) {
      keepRows(gathered, windows)
    }
    return
  }
  const nativeToParse: NativeEntry[] = []
  for (const entry of nativeEntries) {
    const key = `native/${entry.source}/${entry.relPath}`
    const cachedWindows = cachedByFileKey.get(key) ?? []
    if (isFresh(entry, cachedWindows, spawnPatterns)) {
      keepRows(gathered, cachedWindows)
    } else {
      // Mark the base key present so a later prune step (if any) doesn't drop
      // the file just because its window suffixes haven't been written yet.
      gathered.present.add(key)
      nativeToParse.push(entry)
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
    keepRows(gathered, windows)
    if (windows.length > 0) gathered.reparsed += 1
  }
}

/**
 * Reconstructed sessions from ~/.claude/history.jsonl.
 * The permanent prompt log survives Claude Code's transcript cleanup, so it
 * backfills sessions whose JSONL files were deleted (no tokens — just prompt
 * counts, project, and a rough time window). Parsed fresh on every Electron
 * load (single small file); non-Electron clients carry the cached entries
 * through, same as native. Coverage filtering happens later (`oneRecordPerSessionBlock`) —
 * a history row is dropped whenever a real transcript covers its sessionId.
 */
function gatherPromptLog(historyText: string | null, nativeAvailable: boolean, cached: Rows, gathered: GatheredSessionsBlock) {
  if (!nativeAvailable || !historyText) {
    for (const [path, sess] of Object.entries(cached)) {
      if (!path.startsWith('history/')) continue
      gathered.present.add(path)
      gathered.next[path] = sess
    }
  } else {
    const historySessions = parseClaudeHistoryBlock(historyText, 0)
    let historyChanged = false
    for (const s of historySessions) {
      gathered.present.add(s.path)
      gathered.next[s.path] = s
      const before = cached[s.path]
      if (!before || before.userMsgCount !== s.userMsgCount || before.endedIso !== s.endedIso) {
        historyChanged = true
      }
    }
    if (historyChanged) gathered.reparsed += 1
  }
}

/**
 * Every session row there is, before one record is chosen for each session.
 *
 * On non-Electron clients (iPhone/web) the native IPC isn't present, so
 * nothing can be listed. We still want the cached native
 * sessions (Electron wrote them, iCloud synced them) — `gatherTranscripts`
 * does it by carrying every cached native row through unchanged when the native
 * source isn't available locally.
 */
export async function gatherAiSessionsBlock(fs: VaultFS, walked: VaultEntry[] | null, readCached: () => Promise<Rows>) {
  const nativeAvailable = nativeAiSourcesAvailable()
  const sourcePrefixes = readVaultSessionPrefixesBlock()
  // Only the session folders, not the whole vault (Settings ▸ AI Activity ▸ Session sources)
  const [vaultSessions, nativeEntries, historyText] = await Promise.all([
    walked?.filter(entry => sourcePrefixes.some(prefix => entry.path.startsWith(prefix)))
      ?? walkVaultFoldersBlock(fs, sourcePrefixes, ['.md']),
    nativeAvailable ? listNativeAiSessions().catch(() => null) : null,
    readClaudeHistory(),
  ])

  const cached = await readCached()
  const gathered: GatheredSessionsBlock = { next: {}, present: new Set(), reparsed: 0 }
  await gatherVaultNotes(fs, vaultSessions, cached, gathered)
  await gatherTranscripts(nativeEntries, cached, gathered)
  gatherPromptLog(historyText, nativeAvailable, cached, gathered)
  return { ...gathered, nativeAvailable, cached }
}
