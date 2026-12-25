// On-disk store for the parsed AI-activity cache, in the vault so iCloud
// carries the Mac's parses to the phone.
//
//   .thinking-space/ai-activity-cache/v<version>.<YYYY-MM>.json
//
// One file per month of session start. A write rewrites only the months whose
// content changed — in practice the current one — so a busy agent day no
// longer re-uploads the whole history. Measured before the split
// (2026-10-16): one 4.1 MB file rewritten on every transcript change, ~12×/h
// with agents running, ~50 MB/h of iCloud upload for nearly-static history.
//
// Reads fingerprint each month file (mtime+size) and reuse the parse of
// unchanged months in memory, or across launches from IndexedDB, where each
// month is mirrored (iOS cold starts).
//
// A changed session costs what a session costs. While agents work, something
// changes at every look, and each look made the text of every month and copied
// the whole cache twice: some 50 MB thrown away (2026-12-24). So what is new is
// kept in memory and written now and then (rareWriteBlock), and only the months
// it is in are looked at. A crash loses only that: the transcripts that changed
// since are parsed again at the next start, as those in use are at any start.
//
// The pre-split single file is read once to
// migrate and never written again — left in place so an older app build
// still finds its data.

import { tabCacheHashBlock } from '@/services/lego_blocks/integrations/tabCacheStoreBlock'
import type { VaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { listIfThereBlock } from '@/services/lego_blocks/integrations/readIfThereBlock'
import { getStoredVaultRoot } from '@/services/lego_blocks/units/storageKeyBlock'
import type { ParsedSession } from '@/services/lego_blocks/units/aiActivityParserBlock'
import {
  readMirroredMonthsBlock,
  writeMirroredMonthsBlock,
  type AiActivityMirroredMonthBlock,
} from '@/services/lego_blocks/integrations/aiActivitySnapshotStoreBlock'
import { rareWriteBlock } from '@/services/lego_blocks/units/rareWriteBlock'

export interface AiActivityCacheFile {
  version: number
  /** Map of path -> parsed session, keyed by vault-relative path. */
  sessions: Record<string, ParsedSession>
  /** Unix-seconds timestamp when the cache was last written. */
  updatedAt: number
}

const LEGACY_CACHE_PATH = '.thinking-space/ai-activity-cache.json'
const CACHE_DIR = '.thinking-space'
const SHARD_DIR = '.thinking-space/ai-activity-cache'

interface MonthMemo {
  fingerprint: string
  sessions: Record<string, ParsedSession>
}

let _months = new Map<string, MonthMemo>()
/** Month → a short hash of what its file says (monthHash), only where this device writes, so a write can skip
 *  months whose content did not change. It is kept with the mirror, or the first write after a start would put
 *  every month into iCloud again. Never the text: that was 31 MB of the page with 16 MB of files, since one
 *  dash or arrow in a text makes every letter two bytes. */
let _hashes = new Map<string, string>()
/** Everything, as the files with this fingerprint say or, while something waits to be written, newer. */
let _whole: { fingerprint: string; cache: AiActivityCacheFile } | null = null
/** The files as the last read found them. */
let _seen = ''
let _toWrite: { fs: VaultFS; cache: AiActivityCacheFile; vaultRoot: string } | null = null

/** Other devices see what this one parsed this much later at most, while the app is in front. */
const WRITE_EVERY_MS = 15 * 60_000
const WRITE_HIDDEN_MS = 5 * 60_000
let writing: Promise<void> = Promise.resolve()
const writer = rareWriteBlock(async () => {
  const waiting = _toWrite
  _toWrite = null
  // Another vault was opened meanwhile: what waited is not its
  if (!waiting || waiting.vaultRoot !== (getStoredVaultRoot() ?? '')) return
  writing = writeAiActivityCacheStoreBlock(waiting.fs, waiting.cache, waiting.vaultRoot)
  await writing
}, { everyMs: WRITE_EVERY_MS, hiddenMs: WRITE_HIDDEN_MS })

/** The cache as it is from now on. It is read back at once, and written to the vault when it is time. */
export async function keepAiActivityCacheBlock(fs: VaultFS, cache: AiActivityCacheFile, vaultRoot: string): Promise<void> {
  _whole = { fingerprint: _seen, cache }
  _toWrite = { fs, cache, vaultRoot }
  await writer.ask()
}

/** Forget every parse held in memory (e.g. when session sources change). */
export function resetAiActivityCacheStoreBlock(): void {
  _months = new Map()
  _hashes = new Map()
  _whole = null
  _toWrite = null
  writer.drop()
}

const fileName = (version: number, month: string) => `v${version}.${month}.json`

export function aiActivityCacheMonthBlock(session: ParsedSession): string {
  const month = session.startedIso?.slice(0, 7) ?? ''
  return /^\d{4}-\d{2}$/.test(month) ? month : 'undated'
}

/** Month → fingerprint for every month file of `version` on disk. Throws when the folder cannot be read just now. */
async function statMonths(fs: VaultFS, version: number): Promise<Map<string, string>> {
  const out = new Map<string, string>()
  const { files } = await listIfThereBlock(fs, SHARD_DIR)
  const prefix = `v${version}.`
  await Promise.all(files.map(async file => {
    if (!file.startsWith(prefix) || !file.endsWith('.json')) return
    const month = file.slice(prefix.length, -'.json'.length)
    try {
      const st = await fs.stat(`${SHARD_DIR}/${file}`)
      if (!st.isDirectory) out.set(month, `${st.mtime}:${st.size}`)
    } catch {
      // An undownloaded iCloud placeholder: no fingerprint, so it is read.
      out.set(month, `unknown:${Date.now()}`)
    }
  }))
  return out
}

const combine = (fingerprints: Map<string, string>) =>
  [...fingerprints].sort(([a], [b]) => a.localeCompare(b)).map(([m, fp]) => `${m}=${fp}`).join('|')

async function readLegacy(fs: VaultFS, version: number): Promise<AiActivityCacheFile | null> {
  try {
    if (!(await fs.exists(LEGACY_CACHE_PATH))) return null
    const parsed = JSON.parse(await fs.read(LEGACY_CACHE_PATH)) as AiActivityCacheFile
    if (parsed.version !== version || !parsed.sessions || typeof parsed.sessions !== 'object') return null
    return parsed
  } catch {
    return null
  }
}

/**
 * The whole cache, or null when there is none (or a month can't be read — a
 * partial picture is worse than re-parsing; a device that cannot re-parse gets the
 * error, since "no sessions" would be false). `willWrite` on the device that
 * writes, so its next write can tell which months actually changed.
 */
export async function readAiActivityCacheStoreBlock(
  fs: VaultFS,
  version: number,
  vaultRoot: string,
  willWrite: boolean,
): Promise<AiActivityCacheFile | null> {
  // Not in the middle of a write, when some files are new and some are not
  await writing
  const fingerprints = await statMonths(fs, version).catch((error: unknown) => {
    if (!willWrite) throw error
    return new Map<string, string>()
  })
  const combined = _seen = combine(fingerprints)
  if (_whole?.fingerprint === combined) return _whole.cache
  if (fingerprints.size === 0) return readLegacy(fs, version)
  const isKnown = (month: string) => _months.get(month)?.fingerprint === fingerprints.get(month)
  const mirrored = new Map((await readMirroredMonthsBlock(version, vaultRoot, new Map([...fingerprints].filter(([month]) => !isKnown(month)))))
    .map(row => [row.month, row]))

  const next = new Map<string, MonthMemo>()
  const hashes = new Map<string, string>()
  const read: AiActivityMirroredMonthBlock[] = []
  let updatedAt = 0
  try {
    for (const [month, fingerprint] of fingerprints) {
      const row = mirrored.get(month)
      const known = isKnown(month) ? _months.get(month) : row
      if (known) {
        next.set(month, { fingerprint, sessions: known.sessions })
        const hash = row ? row.hash : _hashes.get(month)
        if (hash) hashes.set(month, hash)
        updatedAt = Math.max(updatedAt, row?.updatedAt ?? 0)
        continue
      }
      const path = `${SHARD_DIR}/${fileName(version, month)}`
      const raw = await (fs.readAside ? fs.readAside(path) : fs.read(path)) // never in the way of a note that is opened
      const parsed = JSON.parse(raw) as AiActivityCacheFile
      if (parsed.version !== version || !parsed.sessions || typeof parsed.sessions !== 'object') {
        throw new Error(`bad month file ${month}`)
      }
      updatedAt = Math.max(updatedAt, parsed.updatedAt ?? 0)
      const hash = willWrite ? monthHash(raw) : undefined
      next.set(month, { fingerprint, sessions: parsed.sessions })
      if (hash) hashes.set(month, hash)
      read.push({ month, fingerprint, sessions: parsed.sessions, updatedAt: parsed.updatedAt ?? 0, hash })
    }
  } catch (error) {
    resetAiActivityCacheStoreBlock()
    if (!willWrite) throw error
    return null
  }
  _months = next
  _hashes = hashes

  const sessions: Record<string, ParsedSession> = {}
  for (const memo of next.values()) Object.assign(sessions, memo.sessions)
  const cache = { version, sessions, updatedAt: updatedAt || Math.floor(Date.now() / 1000) }
  _whole = { fingerprint: combined, cache }
  void writeMirroredMonthsBlock(version, vaultRoot, read, fingerprints.keys())
  return cache
}

/** Text of one month file. Keys sorted, so equal content is equal text. */
function monthText(version: number, sessions: Record<string, ParsedSession>, updatedAt: number): string {
  const sorted: Record<string, ParsedSession> = {}
  for (const path of Object.keys(sessions).sort()) sorted[path] = sessions[path]
  return JSON.stringify({ version, sessions: sorted, updatedAt })
}

/** A hash of a month's text without its trailing top-level updatedAt stamp, which says nothing of the content. */
function monthHash(text: string): string {
  const at = text.lastIndexOf(',"updatedAt":')
  return tabCacheHashBlock(at >= 0 ? text.slice(0, at) : text)
}

const sameRows = (a: Record<string, ParsedSession>, b: Record<string, ParsedSession>): boolean => {
  const paths = Object.keys(a)
  return paths.length === Object.keys(b).length && paths.every(path => a[path] === b[path])
}

/** Write the cache, touching only the months whose content changed. */
export async function writeAiActivityCacheStoreBlock(
  fs: VaultFS,
  cache: AiActivityCacheFile,
  vaultRoot: string,
): Promise<void> {
  const before = _whole
  try {
    for (const dir of [CACHE_DIR, SHARD_DIR]) {
      if (!(await fs.exists(dir))) await fs.mkdir(dir)
    }
    const byMonth = new Map<string, Record<string, ParsedSession>>()
    for (const [path, session] of Object.entries(cache.sessions)) {
      const month = aiActivityCacheMonthBlock(session)
      const bucket = byMonth.get(month) ?? {}
      bucket[path] = session
      byMonth.set(month, bucket)
    }

    const wrote: string[] = []
    for (const [month, sessions] of byMonth) {
      // The very same rows: nothing to make a text of
      const known = _months.get(month)
      if (known && _hashes.has(month) && sameRows(known.sessions, sessions)) continue
      const raw = monthText(cache.version, sessions, cache.updatedAt)
      const hash = monthHash(raw)
      if (_hashes.get(month) === hash) {
        if (known) known.sessions = sessions
        continue
      }
      await fs.write(`${SHARD_DIR}/${fileName(cache.version, month)}`, raw)
      _months.set(month, { fingerprint: '', sessions })
      _hashes.set(month, hash)
      wrote.push(month)
    }

    // Months with nothing left in them, and files from other cache versions.
    const keep = new Set([...byMonth.keys()].map(month => fileName(cache.version, month)))
    try {
      for (const file of (await fs.list(SHARD_DIR)).files) {
        if (!keep.has(file)) await fs.delete(`${SHARD_DIR}/${file}`).catch(() => undefined)
      }
    } catch { /* nothing to clean */ }
    for (const held of [_months, _hashes]) {
      for (const month of [...held.keys()]) if (!byMonth.has(month)) held.delete(month)
    }

    // Fresh fingerprints, so the next read doesn't re-read what was just written.
    const fingerprints = await statMonths(fs, cache.version)
    for (const [month, fingerprint] of fingerprints) {
      const memo = _months.get(month)
      if (memo) memo.fingerprint = fingerprint
    }
    _seen = combine(fingerprints)
    // What was kept during this write is newer, and one that was reset stays so
    if (_whole === before) _whole = { fingerprint: _seen, cache }
    else if (_whole) _whole = { fingerprint: _seen, cache: _whole.cache }
    const rows = wrote.flatMap((month): AiActivityMirroredMonthBlock[] => {
      const fingerprint = fingerprints.get(month)
      return fingerprint ? [{ month, fingerprint, sessions: byMonth.get(month)!, updatedAt: cache.updatedAt, hash: _hashes.get(month) }] : []
    })
    if (rows.length > 0) void writeMirroredMonthsBlock(cache.version, vaultRoot, rows, fingerprints.keys())
  } catch {
    // Cache write failures are silent — the next launch just re-parses.
  }
}
