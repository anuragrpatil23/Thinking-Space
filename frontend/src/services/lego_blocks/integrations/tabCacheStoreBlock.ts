import Dexie, { type Table } from 'dexie'
import { getStoredVaultRoot } from '../units/storageKeyBlock'

// What personal tabs have already loaded or worked out, kept on the device so a tab opens with
// its last answer at once. It is a cache and nothing else: the vault is the truth, every entry
// can be thrown away and made again, and the kit always reads the vault right after showing one.
// A tab never opens this store itself (npm run tabs:check refuses `indexedDB`); the kit's data
// hooks and useTabCachedBlock are the only callers.
//
// Every key carries the open vault and TAB_CACHE_FORMAT_BLOCK, so two vaults never share an entry
// and an entry written by older kit code is never read by newer code. Bump the format when what
// the kit hooks return changes shape (a hash of the inputs cannot see a code change).

export const TAB_CACHE_FORMAT_BLOCK = 1
export const TAB_CACHE_DB_NAME_BLOCK = 'ThinkingSpaceTabCache'
/** An answer bigger than this is used but not kept: the cache is for speed, not for storage. */
export const TAB_CACHE_ENTRY_LIMIT_BYTES_BLOCK = 4 * 1024 * 1024
/** Above this, the entries used longest ago are dropped. */
export const TAB_CACHE_TOTAL_LIMIT_BYTES_BLOCK = 48 * 1024 * 1024
const MEMORY_ENTRIES = 40
/** What this session holds in memory at most (iOS kills a page that holds too much; docs/contracts/IOS-MEMORY.md). */
const MEMORY_LIMIT_BYTES = 12 * 1024 * 1024
const USED_AT_STEP_MS = 60 * 60 * 1000

export interface TabCacheEntryBlock<T = unknown> {
  key: string
  tab: string
  value: T
  /** What the value was made from (useTabCachedBlock's inputs and version); '' for a vault read. */
  fingerprint: string
  bytes: number
  /** A hash of the stored value, so an unchanged answer is not written again. */
  hash: string
  usedAt: number
}

class TabCacheDB extends Dexie {
  entries!: Table<TabCacheEntryBlock>

  constructor() {
    super(TAB_CACHE_DB_NAME_BLOCK)
    this.version(1).stores({ entries: '&key, tab, usedAt' })
    this.version(2).stores({ entries: '&key, tab, usedAt, [usedAt+bytes]' })
  }
}

let db: TabCacheDB | null = null
const getDb = () => (db ??= new TabCacheDB())

// The last answers this session, so coming back to a tab does not even wait for the store.
const memory = new Map<string, TabCacheEntryBlock>()
function remember(entry: TabCacheEntryBlock): void {
  memory.delete(entry.key)
  memory.set(entry.key, entry)
  let held = 0
  for (const kept of memory.values()) held += kept.bytes
  for (const [key, kept] of memory) {
    if (memory.size <= MEMORY_ENTRIES && held <= MEMORY_LIMIT_BYTES) break
    if (key === entry.key) continue
    memory.delete(key)
    held -= kept.bytes
  }
}

/** The full key for one cached thing of one tab, in the open vault. */
export function tabCacheKeyBlock(tab: string, what: string): string {
  return `${TAB_CACHE_FORMAT_BLOCK}|${getStoredVaultRoot() ?? ''}|${tab}|${what}`
}

/** A short hash of a text (FNV-1a), enough to tell two answers apart. */
export function tabCacheHashBlock(text: string): string {
  let hash = 0x811c9dc5
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return `${text.length.toString(36)}-${hash.toString(36)}`
}

/** A value as stored text, or null when it cannot be stored (a function, a cycle). */
export function tabCacheTextBlock(value: unknown): string | null {
  try {
    const text = JSON.stringify(value)
    return text === undefined ? null : text
  } catch {
    return null
  }
}

/** The kept entry, from this session or the device. Every failure reads as "nothing kept". */
export async function readTabCacheBlock<T>(key: string): Promise<TabCacheEntryBlock<T> | null> {
  const held = memory.get(key)
  if (held) return held as TabCacheEntryBlock<T>
  const row = await getDb().entries.get(key).catch(() => undefined)
  if (!row) return null
  remember(row)
  const now = Date.now()
  if (now - row.usedAt > USED_AT_STEP_MS) void getDb().entries.update(key, { usedAt: now }).catch(() => undefined)
  return row as TabCacheEntryBlock<T>
}

/** The entry already in this session's memory, without waiting: for a first paint. */
export function peekTabCacheBlock<T>(key: string): TabCacheEntryBlock<T> | null {
  return (memory.get(key) as TabCacheEntryBlock<T> | undefined) ?? null
}

/**
 * Keep a value. Nothing is written when the same value is already kept, and a value too big or
 * not storable is only not kept: the tab still has it.
 */
export async function writeTabCacheBlock<T>(key: string, tab: string, value: T, fingerprint = ''): Promise<void> {
  const text = tabCacheTextBlock(value)
  const bytes = text === null ? 0 : text.length * 2
  if (text === null || bytes > TAB_CACHE_ENTRY_LIMIT_BYTES_BLOCK) {
    memory.delete(key)
    await getDb().entries.delete(key).catch(() => undefined)
    return
  }
  const hash = tabCacheHashBlock(text)
  const held = memory.get(key)
  if (held && held.fingerprint === fingerprint && held.hash === hash) return
  const entry: TabCacheEntryBlock = { key, tab, value, fingerprint, bytes, hash, usedAt: Date.now() }
  remember(entry)
  try {
    await getDb().entries.put(entry)
    await trimTabCacheBlock()
  } catch { /* a full or unavailable store: the value was still shown, it is only not kept */ }
}

/** Every entry's key and size, used longest ago first, from the index alone: the values are up to 48 MB, and this is asked on every write. */
async function entrySizes(): Promise<Array<{ key: string; bytes: number }>> {
  const store = getDb()
  return store.transaction('r', store.entries, async () => {
    const byUse = store.entries.orderBy('[usedAt+bytes]')
    const [marks, keys] = await Promise.all([byUse.keys(), byUse.primaryKeys()])
    return keys.map((key, i) => ({ key: key as string, bytes: (marks[i] as unknown as [number, number])[1] }))
  })
}

/** Drop the entries used longest ago until the whole store fits its limit. */
export async function trimTabCacheBlock(limit = TAB_CACHE_TOTAL_LIMIT_BYTES_BLOCK): Promise<void> {
  const rows = await entrySizes().catch(() => [])
  let total = rows.reduce((sum, row) => sum + row.bytes, 0)
  const drop: string[] = []
  for (const row of rows) {
    if (total <= limit) break
    total -= row.bytes
    drop.push(row.key)
  }
  if (drop.length === 0) return
  for (const key of drop) memory.delete(key)
  await getDb().entries.bulkDelete(drop).catch(() => undefined)
}

/** Forget one entry. */
export async function deleteTabCacheBlock(key: string): Promise<void> {
  memory.delete(key)
  await getDb().entries.delete(key).catch(() => undefined)
}

/** Forget what one tab kept, or what every tab kept. */
export async function clearTabCacheBlock(tab?: string): Promise<void> {
  if (tab === undefined) {
    memory.clear()
    await getDb().entries.clear().catch(() => undefined)
    return
  }
  for (const [key, entry] of memory) if (entry.tab === tab) memory.delete(key)
  await getDb().entries.where('tab').equals(tab).delete().catch(() => undefined)
}

/** Forget this session's memory only (tests, a vault switch). */
export function forgetTabCacheMemoryBlock(): void {
  memory.clear()
}
