// Durable store + loader for user-authored manual sessions. The log lives in
// the vault at ai-activity/manual-sessions.jsonl (the durable AI-activity home)
// — alongside the harvested raw under ai-activity/raw-sessions/ and the derived
// digests, all in one folder now. A manual session is first-party authored
// data, so writes ride the folder's general write permission (either the
// raw-signal or the digests-mirror opt-in — see getVaultWriteAiActivityAnyEnabled),
// NOT the digests-mirror opt-in specifically. Reads are best-effort (show
// whatever is already in the vault even if the user later toggled off).

import { changeFileBlock } from '@/services/lego_blocks/integrations/changeFileBlock'
import { tellFailureBlock } from '@/services/lego_blocks/units/debugLogBlock'
import { readIfThereBlock } from '@/services/lego_blocks/integrations/readIfThereBlock'
import { unreadLinesBlock } from '@/services/lego_blocks/units/keepUnknownBlock'
import type { VaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import type { ParsedSession } from '@/services/lego_blocks/units/aiActivityParserBlock'
import {
  parseManualSessionLog,
  type ManualSessionRecord,
} from '@/services/lego_blocks/units/manualSessionParserBlock'
import { getVaultWriteAiActivityAnyEnabled } from '@/services/lego_blocks/units/vaultWritePrefsBlock'

const MANUAL_DIR = 'ai-activity'
const MANUAL_LOG_PATH = `${MANUAL_DIR}/manual-sessions.jsonl`

function parseLogText(text: string): ManualSessionRecord[] {
  const out: ManualSessionRecord[] = []
  for (const line of text.split('\n')) {
    const t = line.trim()
    if (!t) continue
    try {
      out.push(JSON.parse(t) as ManualSessionRecord)
    } catch {
      // Skip a corrupt line rather than dropping the whole log.
    }
  }
  return out
}

async function readRecords(fs: VaultFS): Promise<{ text: string; records: ManualSessionRecord[] }> {
  const text = (await readIfThereBlock(fs, MANUAL_LOG_PATH)) ?? ''
  return { text, records: parseLogText(text) }
}

/** `change` answers the whole new list, or null to leave it. False when it could not be saved. */
async function changeRecords(fs: VaultFS, change: (records: ManualSessionRecord[]) => ManualSessionRecord[] | null): Promise<boolean> {
  if (!(await getVaultWriteAiActivityAnyEnabled())) return false
  try {
    await changeFileBlock(MANUAL_LOG_PATH, (text) => {
      const next = change(parseLogText(text ?? ''))
      return next && [...unreadLinesBlock(text ?? ''), ...next.map(r => JSON.stringify(r))].map(line => `${line}\n`).join('')
    }, fs)
    return true
  } catch {
    return false
  }
}

/** Create one manual session. Requires any AI-Activity vault-write opt-in;
 *  returns false (no-op) when both are off so callers can nudge the user. */
export function appendManualSession(fs: VaultFS, record: ManualSessionRecord): Promise<boolean> {
  return changeRecords(fs, records => (records.some(r => r.key === record.key) ? null : [...records, record]))
}

/** Edit a manual session in place by key. */
export async function editManualSession(
  fs: VaultFS,
  input: Pick<ManualSessionRecord, 'key' | 'project' | 'topic' | 'startMs' | 'endMs'> & { note?: string },
): Promise<boolean> {
  const { key, project, topic, note, startMs, endMs } = input
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) return false
  let isThere = false
  const isSaved = await changeRecords(fs, (records) => {
    isThere = records.some(r => r.key === key)
    return isThere ? records.map(r => (r.key === key ? { ...r, project, topic, note, startMs, endMs, recordedAt: Date.now() } : r)) : null
  })
  return isSaved && isThere
}

/** Delete a manual session by key. */
export function deleteManualSession(fs: VaultFS, key: string): Promise<boolean> {
  return changeRecords(fs, records => (records.some(r => r.key === key) ? records.filter(r => r.key !== key) : null))
}

/** Fetch one record (for the edit modal — carries the note that the projected
 *  ParsedSession/chain drops). */
export async function getManualSession(fs: VaultFS, key: string): Promise<ManualSessionRecord | null> {
  try {
    const { records } = await readRecords(fs)
    return records.find(r => r.key === key) ?? null
  } catch {
    return null
  }
}

/** As last read, for when the file cannot be read: the hours in it are not gone. */
const lastRead = new WeakMap<VaultFS, ManualSessionRecord[]>()

/** Load all manual sessions as ParsedSessions. Best-effort, unconditional read. */
export async function loadManualSessions(fs: VaultFS): Promise<ParsedSession[]> {
  try {
    lastRead.set(fs, (await readRecords(fs)).records)
  } catch (error) {
    tellFailureBlock('The sessions you entered by hand could not be read just now, so new ones may be missing from the hours.', error, 'AI activity')
  }
  return parseManualSessionLog(lastRead.get(fs) ?? [])
}
