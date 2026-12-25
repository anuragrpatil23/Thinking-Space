// Durable store for in-app reading/drawing spans (TS markdown + Excalidraw).
//
// Layout — one file per local day per install:
//
//   ai-activity/raw-sessions/thinkingspace/reading/2026-08-30.a3f1c2.jsonl
//
// Two properties come out of that naming, and both matter:
//
//  1. **Appends touch one small file.** VaultFS has no atomic append, so every
//     append is read-modify-write. A single growing log means rewriting the
//     whole history into an iCloud-synced, *watched* directory every time a
//     document closes — the shape docs/contracts/ENERGY.md was written about
//     (`home-snapshot.json`). A day file holds a few dozen rows forever, and
//     yesterday's is never touched again.
//  2. **Two installs can never collide.** One shared file appended by a Mac
//     and an iPad on the same day is an iCloud conflict copy waiting to
//     happen, and the losing rows are simply gone. Disjoint filenames merge by
//     concatenation.
//
// The filename is also an index: the loader filters by date without opening
// anything, so a range query costs a directory listing.
//
// The legacy single `reading.jsonl` is deliberately NOT read. Its rows were
// wall-clock open-time, not measured attention, so counting them beside
// measured spans would silently mix two methods in one total. The file is left
// on disk untouched.

import { addLinesBlock, changeFileBlock } from '@/services/lego_blocks/integrations/changeFileBlock'
import { listIfThereBlock } from '@/services/lego_blocks/integrations/readIfThereBlock'
import { unreadLinesBlock } from '@/services/lego_blocks/units/keepUnknownBlock'
import type { VaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import type { ParsedSession } from '@/services/lego_blocks/units/aiActivityParserBlock'
import { keepReadingDaysBlock, readKeptReadingDaysBlock } from '@/services/lego_blocks/integrations/aiActivitySnapshotStoreBlock'
import { getReadingInstallIdBlock, getStoredVaultRoot } from '@/services/lego_blocks/units/storageKeyBlock'
import { getVaultWriteAiActivityAnyEnabled } from '@/services/lego_blocks/units/vaultWritePrefsBlock'
import { readRecordTextBlock } from '@/services/lego_blocks/integrations/readOnceBlock'
import { traceReadingBlock } from '@/services/lego_blocks/units/readingTraceBlock'
import {
  mergeReadingRecordsBlock,
  parseThinkingspaceReadingLog,
  readingRecordStartFromKeyBlock,
  type ThinkingspaceReadingRecord,
} from '@/services/lego_blocks/units/thinkingspaceReadingParserBlock'

const READING_DIR = 'ai-activity/raw-sessions/thinkingspace/reading'

/** `YYYY-MM-DD.<install>.jsonl` — nothing else in the folder is ours. */
const DAY_FILE_PATTERN = /^(\d{4}-\d{2}-\d{2})\.[0-9a-f]{6,}\.jsonl$/

/** Local calendar date for a timestamp. Local rather than UTC because "what
 *  did I read today" is a question about the reader's day, not about UTC. */
export function readingDayKeyBlock(ms: number): string {
  const d = new Date(ms)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function dayFilePath(dayKey: string, installId: string): string {
  return `${READING_DIR}/${dayKey}.${installId}.jsonl`
}

function parseLogText(text: string): ThinkingspaceReadingRecord[] {
  const out: ThinkingspaceReadingRecord[] = []
  for (const line of text.split('\n')) {
    const t = line.trim()
    if (!t) continue
    try {
      out.push(JSON.parse(t) as ThinkingspaceReadingRecord)
    } catch {
      // Skip a corrupt line rather than dropping the whole day.
    }
  }
  return out
}

/** `before` is the file being replaced: its lines that cannot be read stay in it. */
function serializeLog(before: string, records: ThinkingspaceReadingRecord[]): string {
  const lines = [...unreadLinesBlock(before), ...records.map(r => JSON.stringify(r))]
  return lines.length === 0 ? '' : lines.join('\n') + '\n'
}

interface ReadingOutcome { outcome: 'wrote' | 'merged' | 'unchanged'; activeMs?: number }

/**
 * Append one reading span, deduped by key within its day file (idempotent —
 * a repeated emit for the same sitting is a no-op).
 *
 * Gated on the general `ai-activity/` write permission, the same gate manual
 * sessions ride: a reading span is first-party authored durable data living in
 * that folder, so it follows the folder's permission rather than the
 * digests-mirror opt-in specifically.
 *
 * Never throws — a logging failure must not disrupt the viewer. Returns
 * whether the vault now durably holds this span, which is what lets the
 * write-ahead journal know it may forget it. A gate refusal and a failed write
 * both return false: neither put the span anywhere it will survive a restart.
 */
export async function appendReadingSpan(
  fs: VaultFS,
  record: ThinkingspaceReadingRecord,
): Promise<boolean> {
  if (!(await getVaultWriteAiActivityAnyEnabled())) {
    traceReadingBlock({ outcome: 'gate-blocked', path: record.filePath })
    return false
  }
  // File under the sitting's *start*, so a span running past midnight stays
  // whole rather than splitting across two files.
  const path = dayFilePath(readingDayKeyBlock(record.startMs), getReadingInstallIdBlock())
  let outcome: ReadingOutcome = { outcome: 'unchanged' }
  try {
    await changeFileBlock(path, (text) => {
      const records = parseLogText(text ?? '')
      const at = records.findIndex(r => r.key === record.key)
      if (at === -1) {
        outcome = { outcome: 'wrote', activeMs: record.activeMs }
        return addLinesBlock(text, [JSON.stringify(record)])
      }
      // Already present — this is the hide-flush being upgraded by the real
      // close, or the reverse. mergeReadingRecordsBlock decides; rewriting a
      // day file costs nothing at this size.
      const merged = mergeReadingRecordsBlock(records[at], record)
      // The stored row can cover this span already (a longer measurement, or a
      // human's correction). Durable either way.
      if (merged === records[at]) {
        outcome = { outcome: 'unchanged' }
        return null
      }
      const next = [...records]
      next[at] = merged
      outcome = { outcome: 'merged', activeMs: merged.activeMs }
      return serializeLog(text ?? '', next)
    }, fs)
    invalidateDayCacheBlock(path.slice(READING_DIR.length + 1))
    traceReadingBlock({ ...outcome, path: record.filePath, file: path })
    return true
  } catch (err) {
    // Still never throws into the caller — but silence is what made a broken
    // write path indistinguishable from "nothing to write".
    traceReadingBlock({
      outcome: 'error',
      path: record.filePath,
      file: path,
      detail: err instanceof Error ? err.message : String(err),
    })
    return false
  }
}

/** Same-doc rows overlapping an edited window with this much grace on each
 *  side get absorbed, so hand-correcting one sitting doesn't leave fragments
 *  of the same sitting beside it. */
const ABSORB_GRACE_MS = 5 * 60_000

/**
 * Hand-correct one span: set its window and pages, mark it `declared` (a
 * person is now asserting these numbers, and the record must say so), then
 * absorb same-doc rows overlapping the edited window.
 *
 * Scoped to the span's own day file. A sitting and its fragments are on the
 * same local day by construction, so a whole-history scan would buy nothing.
 * In turn with the appends (`changeFileBlock`).
 */
export async function editThinkingspaceReadingRecord(
  fs: VaultFS,
  input: { key: string; startMs: number; endMs: number; pages: number },
): Promise<{ ok: boolean; absorbed: number; total: number }> {
  let result = { ok: false, absorbed: 0, total: 0 }
  if (!(await getVaultWriteAiActivityAnyEnabled())) return result
  const installId = getReadingInstallIdBlock()
  if (
    !Number.isFinite(input.startMs)
    || !Number.isFinite(input.endMs)
    || input.endMs - input.startMs < 60_000
  ) return result

  // Locate the row by the start it was FILED under, not the edited one.
  // Dragging a sitting back across midnight changes input.startMs while
  // the record stays in the original day's file; using the new value would
  // look in the wrong file, find nothing, and silently no-op.
  const filedStartMs = readingRecordStartFromKeyBlock(input.key)
  if (filedStartMs === null) return result
  const path = dayFilePath(readingDayKeyBlock(filedStartMs), installId)
  try {
    await changeFileBlock(path, (text) => {
      result = { ok: false, absorbed: 0, total: 0 }
      const records = parseLogText(text ?? '')
      const idx = records.findIndex(r => r.key === input.key)
      if (idx === -1) return null
      const target = records[idx]

      const updated: ThinkingspaceReadingRecord = {
        ...target,
        method: 'declared',
        startMs: input.startMs,
        endMs: input.endMs,
        activeMs: input.endMs - input.startMs,
        pages: Math.max(1, Math.round(input.pages) || 1),
      }

      const absorbStart = updated.startMs - ABSORB_GRACE_MS
      const absorbEnd = updated.endMs + ABSORB_GRACE_MS
      const survivors: ThinkingspaceReadingRecord[] = []
      let absorbed = 0
      for (let i = 0; i < records.length; i += 1) {
        if (i === idx) continue
        const r = records[i]
        const sameDoc = r.source === updated.source && r.filePath === updated.filePath
        if (sameDoc && r.startMs <= absorbEnd && r.endMs >= absorbStart) {
          absorbed += 1
          continue
        }
        survivors.push(r)
      }
      survivors.splice(Math.min(idx, survivors.length), 0, updated)

      result = { ok: true, absorbed, total: survivors.length }
      return serializeLog(text ?? '', survivors)
    }, fs)
    invalidateDayCacheBlock(path.slice(READING_DIR.length + 1))
  } catch {
    // Best-effort: said by `ok: false`.
    result = { ok: false, absorbed: 0, total: 0 }
  }
  return result
}

// Parsed day files, keyed by filename, each with the time and size its file had.
// The first load pays for the history; every later one reads only the files that
// changed. A past day's can: iCloud may bring the rest of another device's
// evening the next morning (until 2026-12-25 it was not looked at again).
//
// Without this the cost grows without bound: the panel has an "all" preset, so
// a horizon would silently truncate history rather than bound the work.
// Days that are over are also kept on the device (aiActivitySnapshotStoreBlock), so a
// start reads the ones that changed, not a file for every day of the year.
const _dayCache = new Map<string, { stamp: string | null; records: ThinkingspaceReadingRecord[] }>()
let _keptDays: { vaultRoot: string; taken: Promise<void> } | null = null

/** Once for each vault, before the first load: what the last visit read. */
function takeKeptDaysBlock(vaultRoot: string): Promise<void> {
  if (_keptDays?.vaultRoot === vaultRoot) return _keptDays.taken
  if (_keptDays) _dayCache.clear() // another vault's days
  const taken = readKeptReadingDaysBlock(vaultRoot).then((days) => {
    if (_keptDays?.taken !== taken) return
    for (const { name, stamp, records } of days) if (!_dayCache.has(name)) _dayCache.set(name, { stamp, records })
  })
  _keptDays = { vaultRoot, taken }
  return taken
}

function invalidateDayCacheBlock(fileName: string): void {
  _dayCache.delete(fileName)
}

/** Test seam — the cache is module state and would otherwise leak between cases. */
export function resetReadingDayCacheBlock(): void {
  _dayCache.clear()
  _keptDays = null
}

export interface LoadReadingSpansOptions {
  /** Skip day files whose date is before this instant. Filtering happens on
   *  the filename, so excluded days are never opened. */
  sinceMs?: number
}

/**
 * Load in-app reading/drawing spans. Returns [] when nothing has been logged.
 *
 * Reads every install's file for each day in range — a vault synced across a
 * Mac and an iPad has two per day, and both are ours.
 */
export async function loadThinkingspaceReadingSessions(
  fs: VaultFS,
  options: LoadReadingSpansOptions = {},
): Promise<ParsedSession[]> {
  const sinceDayKey = options.sinceMs !== undefined
    ? readingDayKeyBlock(options.sinceMs)
    : null
  const isAsked = (name: string) => {
    const match = DAY_FILE_PATTERN.exec(name)
    return match !== null && (sinceDayKey === null || match[1] >= sinceDayKey)
  }
  const known = (names: string[]) =>
    parseThinkingspaceReadingLog(names.flatMap(name => _dayCache.get(name)?.records ?? []))
  const vaultRoot = getStoredVaultRoot() ?? ''
  await takeKeptDaysBlock(vaultRoot)
  try {
    const { files: listed } = await listIfThereBlock(fs, READING_DIR)
    const names = listed.filter(isAsked)
    if (names.length === 0) return []
    // Null where the platform does not tell when a file changed: then only a day that is over is not read again.
    const stamps = fs.listFileStats
      ? new Map((await fs.listFileStats(READING_DIR)).map(({ name, mtimeMs, size }) => [name, `${mtimeMs} ${size}`]))
      : null

    const todayKey = readingDayKeyBlock(Date.now())
    const isKnown = (name: string) => {
      const kept = _dayCache.get(name)
      return kept !== undefined && !name.startsWith(`${todayKey}.`) && kept.stamp === (stamps?.get(name) ?? null)
    }
    const cold = names.filter(name => !isKnown(name))
    // A file that cannot be read just now is not an empty day: what was known of it stays, and the next load asks again.
    const texts = await Promise.all(
      cold.map(name => readRecordTextBlock(fs, `${READING_DIR}/${name}`).catch(() => null)),
    )
    cold.forEach((name, i) => {
      const text = texts[i]
      if (text !== null) _dayCache.set(name, { stamp: stamps?.get(name) ?? null, records: parseLogText(text) })
    })
    const over = cold.flatMap((name, i) => {
      const stamp = stamps?.get(name)
      return stamp && texts[i] !== null && name < todayKey ? [{ name, stamp, records: _dayCache.get(name)?.records ?? [] }] : []
    })
    if (over.length > 0) void keepReadingDaysBlock(vaultRoot, over, listed.filter(name => DAY_FILE_PATTERN.test(name)))

    return known(names)
  } catch {
    // The folder cannot be read just now: what was read of it before still holds.
    return known([..._dayCache.keys()].filter(isAsked))
  }
}
