import type { VaultFS } from '@/services/lego_blocks/integrations/fsBlock'

// Records are asked for far more often than they change: So Far alone looks at
// thousands each time it is opened. What was read is kept while its file has the
// same time and size, so another look reads only what changed, here or on another
// device. What is kept is shared between callers: nobody changes it in place.

/** In all, not per folder: So Far opens every project's folders together, and thousands of reads would be waiting at once. */
const READS_AT_ONCE = 24
let reading = 0
const waiting: Array<() => void> = []

async function inTurn<T>(read: () => Promise<T>): Promise<T> {
  // A place that comes free is handed on, so nobody else can take it in between.
  if (reading >= READS_AT_ONCE) await new Promise<void>((resolve) => { waiting.push(resolve) })
  else reading += 1
  try {
    return await read()
  } finally {
    const next = waiting.shift()
    if (next) next()
    else reading -= 1
  }
}

interface Kept<T> {
  /** Null where the platform cannot tell when a file changed: it is then read every time. */
  stamp: string | null
  value: T | null
}

export interface ReadOnceBlock<T> {
  /** The files in a folder that end in `extension`, by name, each parsed, without those that cannot be read. A missing folder is empty. */
  folder: (fs: VaultFS, dir: string, extension: string) => Promise<T[]>
  /** One file; null when it is missing or cannot be read. */
  file: (fs: VaultFS, path: string) => Promise<T | null>
  /** Written or taken away here: read again even if the clock and the size say it is the same. */
  forget: (fs: VaultFS, path: string) => void
}

/** `parse` answers null, or throws, for a file that is no such record: it is left out, and never blanks the rest. */
export function readOnceBlock<T>(parse: (text: string) => T | null): ReadOnceBlock<T> {
  const known = new WeakMap<VaultFS, Map<string, Kept<T>>>()

  const readStamped = async (fs: VaultFS, path: string, stamp: string | null): Promise<T | null> => {
    const kept = known.get(fs) ?? new Map<string, Kept<T>>()
    known.set(fs, kept)
    const before = kept.get(path)
    if (stamp && before?.stamp === stamp) return before.value
    try {
      const value = parse(await inTurn(() => fs.read(path)))
      // Not when it was written here meanwhile: what was read is then from before that.
      if (stamp && kept.get(path) === before) kept.set(path, { stamp, value })
      return value
    } catch {
      return null
    }
  }

  return {
    folder: async (fs, dir, extension) => {
      const files = (await stampedFilesIn(fs, dir)).filter(({ name }) => name.endsWith(extension)).sort((a, b) => (a.name < b.name ? -1 : 1))
      const values = await Promise.all(files.map(({ name, stamp }) => readStamped(fs, `${dir}/${name}`, stamp)))
      return values.filter(value => value !== null)
    },
    file: async (fs, path) => {
      let stamp: string | null = null
      try {
        if (!(await fs.exists(path))) return null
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

async function stampedFilesIn(fs: VaultFS, dir: string): Promise<Array<{ name: string; stamp: string | null }>> {
  try {
    if (fs.listFileStats) return (await fs.listFileStats(dir)).map(({ name, mtimeMs, size }) => ({ name, stamp: `${mtimeMs} ${size}` }))
  } catch {
    // Listed without times below.
  }
  try {
    return (await fs.list(dir)).files.map(name => ({ name, stamp: null }))
  } catch {
    return []
  }
}
