import type { VaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { isCertainlyMissingBlock, readIfThereBlock } from '@/services/lego_blocks/integrations/readIfThereBlock'
import { NoAnswerError, withinReadLimit } from '@/services/lego_blocks/units/readLimitBlock'

// Records are asked for far more often than they change: So Far alone looks at
// thousands each time it is opened. What was read is kept while its file has the
// same time and size, so another look reads only what changed, here or on another
// device. What is kept is shared between callers: nobody changes it in place.

/** In all, not per folder: So Far opens every project's folders together, and thousands of reads would be waiting at once. */
const READS_AT_ONCE = 24
/** On the phone, where a file may still be in iCloud: beside a sync's sixteen (VaultWalkPlugin.swift, readQueue). */
const READS_AT_ONCE_PHONE = 8
let reading = 0
const waiting: Array<{ go: () => void; giveUp: (error: unknown) => void }> = []
/** Reads in a row that gave no answer, and after how many the rest is left for the next look (as in a vault sync). */
let silent = 0
const MAX_SILENT = 8

async function inTurn<T>(read: () => Promise<T>, atOnce: number): Promise<T> {
  // A place that comes free is handed on, so nobody else can take it in between.
  if (reading >= atOnce) await new Promise<void>((go, giveUp) => { waiting.push({ go, giveUp }) })
  else reading += 1
  try {
    const answer = await withinReadLimit(read())
    silent = 0
    return answer
  } catch (error) {
    // The rest would each wait as long, for nothing.
    if (!(error instanceof NoAnswerError)) silent = 0
    else if (++silent >= MAX_SILENT) {
      silent = 0
      for (const { giveUp } of waiting.splice(0)) giveUp(error)
    }
    throw error
  } finally {
    const next = waiting.shift()
    if (next) next.go()
    else reading -= 1
  }
}

/**
 * A record's text, in its turn. On the phone it has no place among the reads of what a person opens: hundreds of
 * records that iCloud had yet to bring took all of those, and the note that was touched waited behind them.
 */
export function readRecordTextBlock(fs: VaultFS, path: string): Promise<string> {
  const { readAside } = fs
  return readAside ? inTurn(() => readAside.call(fs, path), READS_AT_ONCE_PHONE) : inTurn(() => fs.read(path), READS_AT_ONCE)
}

interface Kept<T> {
  /** Null where the platform cannot tell when a file changed: it is then read every time. */
  stamp: string | null
  value: T | null
}

export interface ReadFolderBlock<T> {
  /** By name. A file that was read and is no such record is left out: these are hand-editable. */
  values: T[]
  /** What is there and could not be read just now (iCloud has not downloaded it): never the same as missing. */
  unread: Array<{ path: string; error: unknown }>
}

export interface ReadOnceBlock<T> {
  /** The files in a folder that end in `extension`, each parsed. A missing folder is empty. */
  folder: (fs: VaultFS, dir: string, extension: string) => Promise<ReadFolderBlock<T>>
  /** One file; null when it is missing or no such record. One that is there and cannot be read throws. */
  file: (fs: VaultFS, path: string) => Promise<T | null>
  /** Written or taken away here: read again even if the clock and the size say it is the same. */
  forget: (fs: VaultFS, path: string) => void
}

/**
 * The record by itself. What a parse cuts out of a text is, in V8, a window on that text, so each record kept
 * its whole file as well: So Far's 5,600 summaries were 22 MB, and are 12 (2026-12-24).
 */
function apart<T>(value: T): T {
  try { return structuredClone(value) } catch { return value } // something in it cannot be copied: kept as it is
}

/** `parse` answers null, or throws, for a file that is no such record. */
export function readOnceBlock<T>(parse: (text: string, path: string) => T | null): ReadOnceBlock<T> {
  const known = new WeakMap<VaultFS, Map<string, Kept<T>>>()

  const parsed = (text: string, path: string): T | null => {
    try { return parse(text, path) } catch { return null }
  }

  const readStamped = async (fs: VaultFS, path: string, stamp: string | null): Promise<T | null> => {
    const kept = known.get(fs) ?? new Map<string, Kept<T>>()
    known.set(fs, kept)
    const before = kept.get(path)
    if (stamp && before?.stamp === stamp) return before.value
    const read = parsed(await readRecordTextBlock(fs, path), path)
    const value = stamp ? apart(read) : read
    // Not when it was written here meanwhile: what was read is then from before that.
    if (stamp && kept.get(path) === before) kept.set(path, { stamp, value })
    return value
  }

  return {
    folder: async (fs, dir, extension) => {
      let listed: Awaited<ReturnType<typeof stampedFilesIn>>
      try {
        listed = await stampedFilesIn(fs, dir)
        // The phone lists a folder it could not reach as empty; asked outright, it throws then.
        if (listed.length === 0) await fs.isMissing?.(dir)
      } catch (error) { return { values: [], unread: [{ path: dir, error }] } }
      const files = listed.filter(({ name }) => name.endsWith(extension)).sort((a, b) => (a.name < b.name ? -1 : 1))
      const unread: ReadFolderBlock<T>['unread'] = []
      const values = await Promise.all(files.map(({ name, stamp }) => readStamped(fs, `${dir}/${name}`, stamp).catch((error: unknown) => {
        unread.push({ path: `${dir}/${name}`, error })
        return null
      })))
      return { values: values.filter(value => value !== null), unread }
    },
    file: async (fs, path) => {
      if (!(await fs.exists(path))) {
        // Also said when nobody could tell. Most projects have no log, so a look does not try to read each.
        if (await isCertainlyMissingBlock(fs, path)) return null
        const text = await readIfThereBlock(fs, path)
        return text === null ? null : parsed(text, path)
      }
      let stamp: string | null = null
      try {
        const { mtime, size } = await fs.stat(path)
        stamp = `${mtime} ${size}`
      } catch {
        // Read without knowing its time.
      }
      return readStamped(fs, path, stamp)
    },
    forget: (fs, path) => { known.get(fs)?.set(path, { stamp: null, value: null }) },
  }
}

/** iCloud's stand-in for a file it has yet to bring goes by that file's name: asked for, it is brought or is `unread`. */
function named(name: string, stamp: string | null): { name: string; stamp: string | null } {
  const standsFor = /^\.(.+)\.icloud$/.exec(name)?.[1]
  return standsFor ? { name: standsFor, stamp: null } : { name, stamp }
}

/** Throws when the folder is there and cannot be listed. */
async function stampedFilesIn(fs: VaultFS, dir: string): Promise<Array<{ name: string; stamp: string | null }>> {
  try {
    if (fs.listFileStats) return (await fs.listFileStats(dir)).map(({ name, mtimeMs, size }) => named(name, `${mtimeMs} ${size}`))
  } catch {
    // Listed without times below.
  }
  try {
    return (await fs.list(dir)).files.map(name => named(name, null))
  } catch (error) {
    if (await fs.exists(dir).catch(() => true)) throw error
    return []
  }
}
