import { deleteTabCacheBlock, readTabCacheBlock, tabCacheKeyBlock, writeTabCacheBlock } from './tabCacheStoreBlock'

// A read kept for a while, so many rows asking for the same file, or a panel opened several times
// in a row, read it once: the general piece behind every "Map of promises with a time" a tab would
// otherwise write by hand. Asks made while a read is under way share it; a read that fails is not
// kept, so the next ask tries again. `keep: 'device'` also keeps the answer in the app's tab cache
// (tabCacheStoreBlock), for reads that are slow and change seldom (a download): the next visit
// uses it while it is younger than `maxAgeMs`.

export interface TabReadCacheOptionsBlock<T> {
  /** The tab's id (for clearing what it kept). */
  tab: string
  /** What is read, unique in the tab: 'fills', 'option-history'. */
  name: string
  /** How long an answer is used before it is read again, and let go of. Leave out to keep it until cleared. */
  maxAgeMs?: number
  /** For large answers: how many keys are kept at once; the one used longest ago goes first. */
  atMost?: number
  /** 'visit' (default): kept in memory until the app closes. 'device': also kept on the device, which needs `maxAgeMs`. */
  keep?: 'visit' | 'device'
  /** With keep 'device': raise it when what is kept changes shape. */
  version?: number
  /** Whether an answer is worth keeping; one that is not is read again next time (a file not there yet). */
  keepWhen?: (value: T) => boolean
}

export interface TabReadCacheBlock<T> {
  /** The kept answer for `key`, or `load()`'s, which is then kept. */
  get: (key: string, load: () => Promise<T>) => Promise<T>
  /** Forget one key, after writing what it reads. */
  forget: (key: string) => void
  /** Forget every key, after a sync or anything else that changes what is read. Device copies made before it are passed over this visit (and are bounded by `maxAgeMs` after). */
  clear: () => void
}

interface HeldBlock<T> { at: number; value: Promise<T> }
interface KeptBlock<T> { at: number; value: T }

/** Declare once at the top of a file, never inside a component. */
export function defineTabReadCacheBlock<T>(options: TabReadCacheOptionsBlock<T>): TabReadCacheBlock<T> {
  const { tab, name, maxAgeMs, atMost = Infinity, keep = 'visit', version = 1, keepWhen } = options
  if (keep === 'device' && maxAgeMs === undefined) throw new Error(`${tab}/${name}: a read kept on the device needs maxAgeMs, so it is read again in time`)
  const held = new Map<string, HeldBlock<T>>()
  // Device copies written before this clear are not used: they may be what was cleared.
  let clearedAt = 0
  const fresh = (at: number) => maxAgeMs === undefined || Date.now() - at < maxAgeMs
  const deviceKey = (key: string) => tabCacheKeyBlock(tab, `read:${name}:v${version}:${key}`)

  const readFresh = (key: string, load: () => Promise<T>): Promise<T> => {
    if (keep !== 'device') return load()
    return (async () => {
      const kept = await readTabCacheBlock<KeptBlock<T>>(deviceKey(key))
      if (kept && kept.value.at > clearedAt && fresh(kept.value.at)) return kept.value.value
      const value = await load()
      if (!keepWhen || keepWhen(value)) void writeTabCacheBlock(deviceKey(key), tab, { at: Date.now(), value })
      return value
    })()
  }

  return {
    get(key, load) {
      const hit = held.get(key)
      held.delete(key)
      if (hit && fresh(hit.at)) {
        held.set(key, hit) // to the newest end
        return hit.value
      }
      const entry: HeldBlock<T> = { at: Date.now(), value: readFresh(key, load) }
      held.set(key, entry)
      const drop = () => { if (held.get(key) === entry) held.delete(key) }
      for (const oldest of held.keys()) { if (held.size <= atMost) break; held.delete(oldest) }
      // Not only too old to be read: gone from memory. The command line runs this too, and must not wait for it.
      if (maxAgeMs !== undefined) (setTimeout(drop, maxAgeMs) as { unref?: () => void }).unref?.()
      entry.value.then(value => { if (keepWhen && !keepWhen(value)) drop() }, drop)
      return entry.value
    },
    forget(key) {
      held.delete(key)
      if (keep === 'device') void deleteTabCacheBlock(deviceKey(key))
    },
    clear() {
      held.clear()
      clearedAt = Date.now()
    },
  }
}
