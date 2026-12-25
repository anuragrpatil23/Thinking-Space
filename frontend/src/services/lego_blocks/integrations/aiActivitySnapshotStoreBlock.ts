// Device-local IndexedDB persistence for AI-activity data.
//
// Three kinds of record, the first two keyed to (CACHE_VERSION, vaultRoot):
//   - snapshot: the final deduped session list from the last successful load.
//     A cold app launch (iOS kills the WKWebView whenever the app backgrounds;
//     an Electron relaunch loses the module-level snapshot) paints from this
//     instantly while the real vault load runs in the background.
//   - mirrored months: the parsed contents of the vault's shared month files
//     (`.thinking-space/ai-activity-cache/`, see aiActivityCacheStoreBlock), a
//     row each, tagged with the file's stat fingerprint. A month whose file did
//     not change skips the multi-MB bridge read + JSON.parse (on iOS those reads
//     also risk an iCloud re-download stall), and one that did costs only itself.
//   - reading days: the lines of the reading log's day files (thinkingspaceReadingBlock),
//     a row each with the time and size its file had. They are the file's own lines, not
//     something worked out from them, so they carry no version.
//
// This is derived data only — the vault stays the source of truth (locked
// decision #3), and a version or vaultRoot mismatch simply falls back to the
// full load path.

import Dexie, { type Table } from 'dexie'
import type { ParsedSession } from '@/services/lego_blocks/units/aiActivityParserBlock'
import type { ThinkingspaceReadingRecord } from '@/services/lego_blocks/units/thinkingspaceReadingParserBlock'

interface AiActivitySnapshotRecord {
  /** Fixed key — one snapshot per storage partition. */
  id: string
  version: number
  vaultRoot: string
  /** Unix ms when the snapshot was written. */
  ts: number
  sessions: ParsedSession[]
}

export interface AiActivityMirroredMonthBlock {
  month: string
  /** `${mtime}:${size}` of the month's file as it was read or written. */
  fingerprint: string
  sessions: Record<string, ParsedSession>
  updatedAt: number
  /** What the file says, as a short hash; on the device that writes the files. */
  hash?: string
}
interface AiActivityMirroredMonthRecord extends AiActivityMirroredMonthBlock {
  version: number
  vaultRoot: string
}

export interface KeptReadingDayBlock {
  /** The file's name, which begins with its day. */
  name: string
  /** The time and size the file had when it was read. */
  stamp: string
  records: ThinkingspaceReadingRecord[]
}

/** So many day files are kept, the latest ones: two years of one device, a year of two. Older ones are read from the vault. */
export const READING_DAYS_KEPT = 750

class AiActivitySnapshotDB extends Dexie {
  snapshots!: Table<AiActivitySnapshotRecord>
  months!: Table<AiActivityMirroredMonthRecord>
  readingDays!: Table<KeptReadingDayBlock & { vaultRoot: string }>

  constructor() {
    super('ThinkingSpaceAiActivitySnapshot')
    this.version(1).stores({
      snapshots: '&id',
      diskCacheMirrors: '&id',
    })
    // One row held every month, and was written whole for each change.
    this.version(2).stores({ diskCacheMirrors: null, months: '&month' })
    this.version(3).stores({ readingDays: '&name' })
  }
}

let _db: AiActivitySnapshotDB | null = null

function getDb(): AiActivitySnapshotDB {
  if (!_db) _db = new AiActivitySnapshotDB()
  return _db
}

const RECORD_ID = 'latest'

export async function readPersistedAiActivitySnapshotBlock(
  version: number,
  vaultRoot: string,
): Promise<ParsedSession[] | null> {
  try {
    const rec = await getDb().snapshots.get(RECORD_ID)
    if (!rec || rec.version !== version || rec.vaultRoot !== vaultRoot) return null
    if (!Array.isArray(rec.sessions) || rec.sessions.length === 0) return null
    return rec.sessions
  } catch {
    return null
  }
}

export async function writePersistedAiActivitySnapshotBlock(
  version: number,
  vaultRoot: string,
  sessions: ParsedSession[],
): Promise<void> {
  try {
    await getDb().snapshots.put({
      id: RECORD_ID,
      version,
      vaultRoot,
      ts: Date.now(),
      sessions,
    })
  } catch {
    // Persistence failures are silent — next launch just does the full load.
  }
}

export async function clearPersistedAiActivitySnapshotBlock(): Promise<void> {
  try {
    await getDb().snapshots.delete(RECORD_ID)
  } catch {
    // ignore
  }
}

/** The mirrored months whose file is still as it was: `fingerprints` says how each is now. */
export async function readMirroredMonthsBlock(
  version: number,
  vaultRoot: string,
  fingerprints: ReadonlyMap<string, string>,
): Promise<AiActivityMirroredMonthBlock[]> {
  if (fingerprints.size === 0) return []
  try {
    const rows = await getDb().months.bulkGet([...fingerprints.keys()])
    return rows.filter((row): row is AiActivityMirroredMonthRecord => row !== undefined && row.version === version
      && row.vaultRoot === vaultRoot && row.fingerprint === fingerprints.get(row.month) && Boolean(row.sessions) && typeof row.sessions === 'object')
  } catch {
    return []
  }
}

/** Mirror these months; one that has no file any more (it is not in `there`) goes. */
export async function writeMirroredMonthsBlock(
  version: number,
  vaultRoot: string,
  months: AiActivityMirroredMonthBlock[],
  there: Iterable<string>,
): Promise<void> {
  try {
    const { months: table } = getDb()
    const known = new Set(there)
    const gone = (await table.toCollection().primaryKeys() as string[]).filter(month => !known.has(month))
    if (gone.length > 0) await table.bulkDelete(gone)
    if (months.length > 0) await table.bulkPut(months.map(month => ({ ...month, version, vaultRoot })))
  } catch {
    // Persistence failures are silent — next load re-reads the vault's files.
  }
}

/** The day files of the reading log as this device read them last; whether each still holds is for the caller to see by its stamp. */
export async function readKeptReadingDaysBlock(vaultRoot: string): Promise<KeptReadingDayBlock[]> {
  try {
    return (await getDb().readingDays.toArray()).filter(row => row.vaultRoot === vaultRoot && Array.isArray(row.records))
  } catch {
    return []
  }
}

/** Keep these days; one whose file is gone (not in `there`), or older than the latest READING_DAYS_KEPT, goes. */
export async function keepReadingDaysBlock(vaultRoot: string, days: KeptReadingDayBlock[], there: string[]): Promise<void> {
  try {
    const { readingDays: table } = getDb()
    const wanted = new Set([...there].sort().slice(-READING_DAYS_KEPT))
    const gone = (await table.toCollection().primaryKeys() as string[]).filter(name => !wanted.has(name))
    if (gone.length > 0) await table.bulkDelete(gone)
    await table.bulkPut(days.filter(day => wanted.has(day.name)).map(day => ({ ...day, vaultRoot })))
  } catch {
    // Persistence failures are silent: the next start reads the files.
  }
}
