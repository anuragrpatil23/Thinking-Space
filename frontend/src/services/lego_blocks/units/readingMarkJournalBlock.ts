// The local copy of a mark that the vault does not hold yet.
//
// A highlight is written here in the same tick it is made, before the vault
// write is even scheduled. iOS kills the web process without a callback, and a
// vault write is an asynchronous hop over the native bridge, so without this
// the newest marks live only in memory for as long as that hop takes
// (docs/contracts/HIGHLIGHTS.md, rule 4).
//
// Unlike the reading-span journal this one has no cap. A span that is dropped
// costs a few seconds of counted time; a mark that is dropped is something the
// reader made. If the store refuses a write the caller is told, and flushes to
// the vault at once instead.

import type { ReadingMarkBlock, ReadingMarkSourceBlock } from '@/services/lego_blocks/units/readingMarkBlock'

const JOURNAL_KEY_BLOCK = 'thinkspc:reading-mark-journal'

export interface ReadingMarkJournalEntryBlock {
  source: ReadingMarkSourceBlock
  id: string
  mark: ReadingMarkBlock
}

function entryKeyBlock(sourceId: string, id: string): string {
  return `${sourceId}/${id}`
}

function readRawBlock(): Record<string, ReadingMarkJournalEntryBlock> {
  try {
    if (typeof localStorage === 'undefined') return {}
    const raw = localStorage.getItem(JOURNAL_KEY_BLOCK)
    if (!raw) return {}
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    return parsed as Record<string, ReadingMarkJournalEntryBlock>
  } catch {
    return {}
  }
}

function writeRawBlock(map: Record<string, ReadingMarkJournalEntryBlock>): boolean {
  try {
    if (typeof localStorage === 'undefined') return false
    if (Object.keys(map).length === 0) localStorage.removeItem(JOURNAL_KEY_BLOCK)
    else localStorage.setItem(JOURNAL_KEY_BLOCK, JSON.stringify(map))
    return true
  } catch {
    return false
  }
}

/** False when the mark could not be journalled: the caller must not rely on
 *  the journal for it and should write the vault now. */
export function journalReadingMarkBlock(entry: ReadingMarkJournalEntryBlock): boolean {
  const map = readRawBlock()
  map[entryKeyBlock(entry.source.id, entry.id)] = entry
  return writeRawBlock(map)
}

/** Forget marks the vault now holds. An entry is only cleared when the vault
 *  copy is at least as new, so a mark edited again while its write was in
 *  flight stays journalled. */
export function clearReadingMarkJournalBlock(
  sourceId: string,
  written: Readonly<Record<string, ReadingMarkBlock>>,
): void {
  const map = readRawBlock()
  let changed = false
  for (const [id, mark] of Object.entries(written)) {
    const key = entryKeyBlock(sourceId, id)
    const entry = map[key]
    if (entry && entry.mark.upd <= mark.upd) {
      delete map[key]
      changed = true
    }
  }
  if (changed) writeRawBlock(map)
}

export function readReadingMarkJournalBlock(): ReadingMarkJournalEntryBlock[] {
  return Object.values(readRawBlock()).filter((entry) =>
    entry && typeof entry.id === 'string' && entry.source && typeof entry.source.id === 'string' && entry.mark)
}
