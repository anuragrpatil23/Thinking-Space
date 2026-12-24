// First: Dexie looks for IndexedDB once, when it is first imported.
import 'fake-indexeddb/auto'
import type { VaultEntry, VaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { createMemoryVaultFsBlock } from './memoryVaultFsBlock'

/** Empty localStorage for a sync test; `deleteDb()` afterwards empties the cache. */
export function resetVaultCacheBlock(): void {
  const store = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    writable: true,
    value: {
      get length() { return store.size },
      clear: () => store.clear(),
      getItem: (key: string) => store.get(key) ?? null,
      key: (index: number) => [...store.keys()][index] ?? null,
      removeItem: (key: string) => { store.delete(key) },
      setItem: (key: string, value: string) => { store.set(key, String(value)) },
    } satisfies Storage,
  })
}

/** A note as it is on disk. `updated` is a day number for `updated_at`. */
export function noteText(note: { uuid: string; key?: string; title?: string; body?: string; updated?: number }): string {
  const day = String(note.updated ?? 1).padStart(2, '0')
  return [
    '---',
    `uuid: ${note.uuid}`,
    `key: ${note.key ?? note.uuid}`,
    `title: ${note.title ?? note.uuid}`,
    'type: thought',
    'level: 5',
    'created_at: "2026-01-01T00:00:00Z"',
    `updated_at: "2026-01-${day}T00:00:00Z"`,
    '---',
    '',
    note.body ?? '',
  ].join('\n')
}

/**
 * The memory vault, with what a sync needs from a disk: a walk that follows the
 * desktop's rules, times, reads that can fail, and counts of what was asked.
 */
export function createDiskVaultBlock(initial: Record<string, string> = {}) {
  const { fs: base, files } = createMemoryVaultFsBlock(initial)
  const times = new Map<string, number>()
  // In seconds, and never behind Date.now(): a sync that starts late, on a busy
  // machine, must not find that a change made after it looks older than it.
  const realSecond = () => Math.floor(Date.now() / 1000)
  let clock = realSecond()
  const now = () => (clock = Math.max(clock, realSecond()))
  for (const path of files.keys()) times.set(path, clock - 1000)
  const failReads = new Set<string>()
  const calls = { walk: 0, read: [] as string[], write: [] as string[] }
  const missing = (path: string) => new Error(`ENOENT: ${path}`)

  const vault = {
    files,
    failReads,
    calls,
    now,
    /** Runs when a walk has its list but has not returned it. */
    afterWalk: null as null | (() => void | Promise<void>),
    /** A change made outside the app. */
    put(path: string, text: string, mtime?: number) {
      clock = now() + 1
      files.set(path, text)
      times.set(path, mtime ?? clock)
    },
    remove(path: string) {
      files.delete(path)
      times.delete(path)
    },
    /** A move keeps the file's time, as a rename on disk does. */
    move(from: string, to: string) {
      const text = files.get(from)
      const time = times.get(from)
      if (text === undefined || time === undefined) throw missing(from)
      vault.remove(from)
      files.set(to, text)
      times.set(to, time)
    },
    resetCalls() {
      calls.walk = 0
      calls.read = []
      calls.write = []
    },
    fs: {
      ...base,
      async read(path) {
        if (!path.startsWith('.thinking-space/')) calls.read.push(path) // of notes, not of the app's own settings
        if (failReads.has(path)) throw new Error(`Injected read failure: ${path}`)
        return base.read(path)
      },
      async write(path, data) {
        calls.write.push(path)
        vault.put(path, data)
      },
      async list(folder) {
        const prefix = folder ? `${folder}/` : ''
        const inside = [...files.keys()].filter(path => path.startsWith(prefix)).map(path => path.slice(prefix.length))
        if (folder && inside.length === 0) throw missing(folder)
        return {
          files: inside.filter(path => !path.includes('/')),
          folders: [...new Set(inside.filter(path => path.includes('/')).map(path => path.split('/')[0]))],
        }
      },
      async stat(path) {
        const text = files.get(path)
        if (text === undefined) throw missing(path)
        return { size: text.length, mtime: times.get(path)! }
      },
      async walkVault(extensions = ['.md']) {
        calls.walk += 1
        const entries: VaultEntry[] = []
        for (const [path, text] of files) {
          if (path.split('/').some(part => part.startsWith('.'))) continue
          if (!extensions.some(ext => path.toLowerCase().endsWith(ext))) continue
          entries.push({ path, size: text.length, mtime: times.get(path)!, ctime: 0 })
        }
        await vault.afterWalk?.()
        return entries
      },
    } satisfies VaultFS as VaultFS,
  }
  return vault
}
